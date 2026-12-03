import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Config } from "@prisma/client";
import * as argon from "argon2";
import { EventEmitter } from "events";
import * as fs from "fs";
import { PrismaService } from "src/prisma/prisma.service";
import {
  isValidTimespanString,
  stringToTimespan,
  Timespan,
} from "src/utils/date.util";
import { parse as yamlParse } from "yaml";
import {
  isDecryptMode,
  isEncryptedSetting,
  loadConfigKey,
  openRows,
  sealValue,
} from "./config-encryption";
import type { configVariables } from "../../prisma/seed/config.seed";
import { YamlConfig } from "../../prisma/seed/config.seed";
import { CONFIG_FILE } from "src/constants";
import { smtpUnverifiedCertificatesWithCredentials } from "src/email/smtp-security.util";

// E2EE content v2 switches. Every running instance enforces and publishes
// the value an administrator last saved.
const CONTENT_V2_SETTING_NAMES = ["contentV2Writes", "contentV2Floor"];

/**
 * Deployment defaults of the E2EE content v2 switches, from
 * E2EE_CONTENT_V2_WRITES and E2EE_CONTENT_V2_FLOOR. A value saved in the
 * administration settings always takes precedence.
 */
export function withContentV2Default<
  T extends { category: string; name: string; defaultValue: string },
>(row: T, env: NodeJS.ProcessEnv = process.env): T {
  if (row.category !== "share") return row;
  const variable =
    row.name === "contentV2Writes"
      ? env.E2EE_CONTENT_V2_WRITES
      : row.name === "contentV2Floor"
        ? env.E2EE_CONTENT_V2_FLOOR
        : undefined;
  const value = variable?.trim().toLowerCase();
  return value === "true" || value === "false"
    ? { ...row, defaultValue: value }
    : row;
}

/**
 * ConfigService extends EventEmitter to allow listening for config updates,
 * now only `update` event will be emitted.
 */
type ConfigVariables = typeof configVariables;
/** Every "category.name" key the seed declares. */
export type ConfigKey = {
  [C in keyof ConfigVariables]: `${C & string}.${keyof ConfigVariables[C] & string}`;
}[keyof ConfigVariables];
type ValueOfType<T> = T extends { type: "number" | "filesize" }
  ? number
  : T extends { type: "boolean" }
    ? boolean
    : T extends { type: "timespan" }
      ? Timespan
      : string;
/** The value `get` returns for a key, from the type the seed gives it. */
export type ConfigValue<K extends ConfigKey = ConfigKey> =
  K extends `${infer C extends keyof ConfigVariables}.${infer N}`
    ? N extends keyof ConfigVariables[C]
      ? ValueOfType<ConfigVariables[C][N]>
      : never
    : never;

@Injectable()
export class ConfigService extends EventEmitter {
  yamlConfig?: YamlConfig;
  logger = new Logger(ConfigService.name);
  private encryptionKey = loadConfigKey();
  private indexingPolicy?: { expiresAt: number; value: Promise<boolean> };

  constructor(
    @Inject("CONFIG_VARIABLES") private configVariables: Config[],
    private prisma: PrismaService,
  ) {
    super();
    this.on("update", (key: string) => {
      if (key === "general.disableIndexing") this.indexingPolicy = undefined;
    });
  }

  // Initialize gets called by the ConfigModule
  async initialize() {
    await this.loadYamlConfig();

    if (this.yamlConfig) {
      await this.migrateInitUser();
    }
  }

  private async loadYamlConfig() {
    let configFile: string = "";
    try {
      configFile = fs.readFileSync(CONFIG_FILE, "utf8");
    } catch {
      this.logger.log(
        "Config.yaml is not set. Falling back to UI configuration.",
      );
    }
    try {
      this.yamlConfig = yamlParse(configFile);

      if (this.yamlConfig) {
        for (const configVariable of this.configVariables) {
          const category = this.yamlConfig[configVariable.category];
          if (!category) continue;
          configVariable.value = category[configVariable.name];
          if (
            configVariable.category === "general" &&
            configVariable.name === "disableIndexing" &&
            configVariable.value != null
          ) {
            configVariable.value = String(configVariable.value);
          }
          this.emit("update", configVariable.name, configVariable.value);
        }
      }
    } catch (e) {
      this.logger.error(
        "Failed to parse config.yaml. Falling back to UI configuration: ",
        e,
      );
    }
  }

  private async migrateInitUser(): Promise<void> {
    if (!this.yamlConfig.initUser?.enabled) return;

    // Only a fresh installation gets this account: an administrator deleted
    // later never comes back with the password kept in the file.
    if ((await this.prisma.user.count()) > 0) {
      this.logger.log("Skip initial user creation. Accounts already exist.");
      return;
    }
    const ldapDN = this.yamlConfig.initUser.ldapDN?.trim() || null;
    await this.prisma.user.create({
      data: {
        email: this.yamlConfig.initUser.email,
        username: this.yamlConfig.initUser.username,
        // A directory account signs in through the directory only.
        password:
          this.yamlConfig.initUser.password && !ldapDN
            ? await argon.hash(this.yamlConfig.initUser.password)
            : null,
        ldapDN,
        isAdmin: this.yamlConfig.initUser.isAdmin,
        // Bootstrap identities are provisioned by the operator, not through
        // public registration. Mark them verified explicitly so the insert
        // trigger cannot create an SMTP bootstrap deadlock.
        emailVerificationRequiredAt: new Date(),
        emailVerifiedAt: new Date(),
      },
    });
  }

  get<K extends ConfigKey>(key: K): ConfigValue<K> {
    return this.read(key) as ConfigValue<K>;
  }

  /** A setting of an OAuth provider whose name is only known at run time. */
  getOAuth<S extends string>(
    provider: string,
    setting: S,
  ): ConfigValue<Extract<ConfigKey, `oauth.${string}-${S}`>> {
    return this.read(`oauth.${provider}-${setting}`) as ConfigValue<
      Extract<ConfigKey, `oauth.${string}-${S}`>
    >;
  }

  private read(key: string): string | number | boolean | Timespan {
    const configVariable = this.configVariables.filter(
      (variable) => `${variable.category}.${variable.name}` == key,
    )[0];

    if (!configVariable) throw new Error(`Config variable ${key} not found`);

    const value = configVariable.value ?? configVariable.defaultValue;

    if (configVariable.type == "number" || configVariable.type == "filesize")
      return parseInt(value);
    if (configVariable.type == "boolean") return value == "true";
    if (configVariable.type == "string" || configVariable.type == "text")
      return value;
    if (configVariable.type == "timespan") return stringToTimespan(value);
  }

  async getByCategory(category: string) {
    const indexing =
      category === "general" && this.isEditAllowed()
        ? await this.prisma.config.findUnique({
            where: {
              name_category: { category: "general", name: "disableIndexing" },
            },
          })
        : null;
    const rows = indexing
      ? [
          ...this.configVariables.filter(
            (row) =>
              row.category !== "general" || row.name !== "disableIndexing",
          ),
          indexing,
        ]
      : this.configVariables;
    const configVariables = rows
      .map((row) => withContentV2Default(row))
      .filter((c) => !c.locked && category == c.category)
      .sort((c1, c2) => c1.order - c2.order);

    return configVariables.map((variable) => {
      return {
        ...variable,
        key: `${variable.category}.${variable.name}`,
        value: variable.value ?? variable.defaultValue,
        allowEdit: this.isEditAllowed(),
      };
    });
  }

  async list() {
    const rows = this.isEditAllowed()
      ? await this.prisma.config.findMany({
          where: {
            OR: [
              { category: "share", name: { in: CONTENT_V2_SETTING_NAMES } },
              { category: "general", name: "disableIndexing" },
            ],
          },
        })
      : [];
    const fresh = openRows(rows, this.encryptionKey);
    const byKey = new Map(
      fresh.map((row) => [`${row.category}.${row.name}`, row]),
    );
    const knownKeys = new Set(
      this.configVariables.map((row) => `${row.category}.${row.name}`),
    );
    const configVariables = [
      ...this.configVariables.map(
        (row) => byKey.get(`${row.category}.${row.name}`) ?? row,
      ),
      ...fresh.filter(
        (row) =>
          row.category === "general" &&
          !knownKeys.has(`${row.category}.${row.name}`),
      ),
    ]
      .map((row) => withContentV2Default(row))
      .filter((c) => !c.secret);

    return configVariables.map((variable) => {
      return {
        ...variable,
        key: `${variable.category}.${variable.name}`,
        value: variable.value ?? variable.defaultValue,
      };
    });
  }

  isSiteIndexingDisabled(): Promise<boolean> {
    const now = Date.now();
    if (!this.indexingPolicy || this.indexingPolicy.expiresAt <= now) {
      this.indexingPolicy = {
        expiresAt: now + 5_000,
        value: this.readSiteIndexingPolicy(),
      };
    }
    return this.indexingPolicy.value;
  }

  private async readSiteIndexingPolicy(): Promise<boolean> {
    if (!this.isEditAllowed()) {
      const row = this.configVariables.find(
        ({ category, name }) =>
          category === "general" && name === "disableIndexing",
      );
      return String(row?.value ?? row?.defaultValue) === "true";
    }

    // Bound the lookup independently of the database connection pool.
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        this.prisma.config
          .findUnique({
            where: {
              name_category: { category: "general", name: "disableIndexing" },
            },
            select: { value: true, defaultValue: true },
          })
          .then((row) => (row?.value ?? row?.defaultValue) === "true"),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(true), 1_000);
        }),
      ]);
    } catch {
      return true;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Whether new E2E uploads must be E2EE content v2. */
  async isContentV2WritesEnabled(): Promise<boolean> {
    const row = this.isEditAllowed()
      ? await this.prisma.config.findUnique({
          where: {
            name_category: { category: "share", name: "contentV2Writes" },
          },
        })
      : this.configVariables.find(
          (row) => row.category === "share" && row.name === "contentV2Writes",
        );
    if (!row) return false;
    const effective = withContentV2Default(row);
    return (effective.value ?? effective.defaultValue) === "true";
  }

  async isContentV2FloorEnabled(): Promise<boolean> {
    const row = this.isEditAllowed()
      ? await this.prisma.config.findUnique({
          where: {
            name_category: { category: "share", name: "contentV2Floor" },
          },
        })
      : this.configVariables.find(
          (row) => row.category === "share" && row.name === "contentV2Floor",
        );
    if (!row) return false;
    const effective = withContentV2Default(row);
    return (effective.value ?? effective.defaultValue) === "true";
  }

  /** Runs every check of updateMany without writing anything. */
  async validateUpdates(
    data: { key: string; value: string | number | boolean }[],
  ) {
    await this.prepareUpdates(data);
  }

  private async prepareUpdates(
    data: { key: string; value: string | number | boolean }[],
  ) {
    if (!this.isEditAllowed())
      throw new BadRequestException(
        "You are only allowed to update config variables via the config.yaml file",
      );
    if (!Array.isArray(data) || data.length > 100)
      throw new BadRequestException(
        "Expected at most 100 configuration updates",
      );
    const prepared = [];
    for (const variable of data)
      prepared.push(await this.prepareUpdate(variable?.key, variable?.value));
    this.assertSmtpCertificatePolicy(data);
    return prepared;
  }

  // The whole batch is validated, then written in one transaction.
  async updateMany(data: { key: string; value: string | number | boolean }[]) {
    const prepared = await this.prepareUpdates(data);
    const rows = await this.prisma.$transaction(async (tx) => {
      const written: Config[] = [];
      for (const { update } of prepared)
        written.push(await tx.config.update(update));
      return written;
    });
    await this.reloadVariables();
    for (const { key, value } of prepared) this.emit("update", key, value);
    return openRows(rows, this.encryptionKey);
  }

  private async reloadVariables() {
    this.configVariables = openRows(
      await this.prisma.config.findMany(),
      this.encryptionKey,
    );
  }

  // Refuses a save that would leave unverified certificates trusted while
  // credentials are configured. A stored combination is only reported.
  private assertSmtpCertificatePolicy(
    data: { key: string; value: string | number | boolean }[],
  ) {
    if (!data.some((variable) => String(variable?.key).startsWith("smtp.")))
      return;
    const pending = new Map(
      data.map((variable) => [variable.key, variable.value]),
    );
    const read = (key: string) => {
      if (pending.has(key)) {
        const value = pending.get(key);
        if (value !== "" && value !== null && value !== undefined) return value;
        return this.configVariables.find(
          (row) => `${row.category}.${row.name}` === key,
        )?.defaultValue;
      }
      try {
        return this.read(key);
      } catch {
        return undefined;
      }
    };
    if (smtpUnverifiedCertificatesWithCredentials(read))
      throw new BadRequestException(
        "Unverified certificates cannot be trusted with SMTP credentials. Turn this option off, or add your server's authority with SMTP_TLS_CA_FILE.",
      );
  }

  private storedValue(category: string, name: string, value: string) {
    return this.encryptionKey &&
      !isDecryptMode() &&
      isEncryptedSetting(category, name)
      ? sealValue(this.encryptionKey, category, name, value)
      : value;
  }

  private async prepareUpdate(key: string, value: string | number | boolean) {
    if (
      typeof key !== "string" ||
      !/^[a-zA-Z][a-zA-Z0-9-]*\.[a-zA-Z][a-zA-Z0-9-]*$/.test(key)
    )
      throw new BadRequestException("Invalid configuration update");
    const configVariable = await this.prisma.config.findUnique({
      where: {
        name_category: {
          category: key.split(".")[0],
          name: key.split(".")[1],
        },
      },
    });

    if (!configVariable || configVariable.locked)
      throw new NotFoundException("Config variable not found");

    if (value === "") {
      value = null;
    } else if (
      typeof value != configVariable.type &&
      typeof value == "string" &&
      configVariable.type != "text" &&
      configVariable.type != "timespan"
    ) {
      throw new BadRequestException(
        `Config variable must be of type ${configVariable.type}`,
      );
    }
    if (configVariable.type === "timespan" && !isValidTimespanString(value)) {
      throw new BadRequestException(
        "Config variable must be a non-negative integer followed by a supported time unit",
      );
    }

    this.validateConfigVariable(key, value);

    return {
      key,
      value,
      update: {
        where: {
          name_category: {
            category: key.split(".")[0],
            name: key.split(".")[1],
          },
        },
        data: {
          value:
            value === null
              ? null
              : this.storedValue(
                  key.split(".")[0],
                  key.split(".")[1],
                  value.toString(),
                ),
        },
      },
    };
  }

  async update(key: string, value: string | number | boolean) {
    const [updatedVariable] = await this.updateMany([{ key, value }]);
    return updatedVariable;
  }

  validateConfigVariable(key: string, value: string | number | boolean) {
    const validations = [
      {
        key: "share.shareIdLength",
        condition: (value: number) => value >= 8 && value <= 50,
        message:
          "Share ID length must be between 8 and 50 (values below 8 are vulnerable to brute-force enumeration)",
      },
      {
        key: "share.zipCompressionLevel",
        condition: (value: number) => value >= 0 && value <= 9,
        message: "Zip compression level must be between 0 and 9",
      },
      {
        key: "security.loginMaxFailures",
        condition: (value: number) => value >= 3 && value <= 20,
        message: "Login failure threshold must be between 3 and 20",
      },
      {
        key: "security.loginBaseLockMinutes",
        condition: (value: number) => value >= 1 && value <= 1440,
        message: "Initial login lock must be between 1 and 1440 minutes",
      },
      {
        key: "security.loginMaxLockMinutes",
        condition: (value: number) => value >= 1 && value <= 10080,
        message: "Maximum login lock must be between 1 and 10080 minutes",
      },
      {
        key: "security.loginFailureWindowMinutes",
        condition: (value: number) => value >= 5 && value <= 10080,
        message: "Login failure window must be between 5 and 10080 minutes",
      },
      {
        key: "altcha.algorithm",
        condition: (value: string) =>
          ["PBKDF2/SHA-256", "PBKDF2/SHA-384", "PBKDF2/SHA-512"].includes(
            value,
          ),
        message:
          "ALTCHA algorithm must be PBKDF2/SHA-256, PBKDF2/SHA-384 or PBKDF2/SHA-512",
      },
      {
        key: "altcha.cost",
        condition: (value: number) => value >= 1000 && value <= 250000,
        message: "ALTCHA cost must be between 1000 and 250000",
      },
      {
        key: "altcha.effort",
        condition: (value: number) => value >= 1 && value <= 10000,
        message: "ALTCHA effort must be between 1 and 10000",
      },
      {
        key: "altcha.expiresInSeconds",
        condition: (value: number) => value >= 60 && value <= 3600,
        message:
          "ALTCHA challenge expiration must be between 60 and 3600 seconds",
      },
      {
        key: "altcha.type",
        condition: (value: string) =>
          ["native", "checkbox", "switch"].includes(value),
        message: "ALTCHA type must be native, checkbox or switch",
      },
      {
        key: "altcha.codeChallengeDisplay",
        condition: (value: string) =>
          ["standard", "overlay", "bottomsheet"].includes(value),
        message:
          "ALTCHA code challenge display must be standard, overlay or bottomsheet",
      },
      {
        key: "altcha.display",
        condition: (value: string) =>
          ["standard", "bar", "floating", "overlay", "invisible"].includes(
            value,
          ),
        message:
          "ALTCHA display must be standard, bar, floating, overlay or invisible",
      },
      {
        key: "altcha.auto",
        condition: (value: string) =>
          ["off", "onfocus", "onload", "onsubmit"].includes(value),
        message: "ALTCHA auto mode must be off, onfocus, onload or onsubmit",
      },
    ];

    const validation = validations.find((validation) => validation.key == key);
    if (validation && !validation.condition(value as never)) {
      throw new BadRequestException(validation.message);
    }
  }

  isEditAllowed(): boolean {
    return this.yamlConfig === undefined || this.yamlConfig === null;
  }
}
