import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, X509Certificate } from "node:crypto";
import dns from "node:dns";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { ConfigController } from "src/config/config.controller";
import { ConfigService } from "src/config/config.service";
import {
  ForbiddenException,
  InternalServerErrorException,
} from "@nestjs/common";
import { EmailService } from "src/email/email.service";
import {
  SMTP_CA_FILE_ENV,
  smtpCertificateAuthorities,
  smtpTransportSecurity,
} from "src/email/smtp-security.util";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("SMTP transport security");

const DOMAIN = "smtp.invalid";
const USER = `relay-${randomBytes(4).toString("hex")}`;
const SECRET = randomBytes(18).toString("base64url");
const OTHER_USER = `general-${randomBytes(4).toString("hex")}`;
const OTHER_SECRET = randomBytes(18).toString("base64url");
const ACCOUNTS = new Map([
  [USER, SECRET],
  [OTHER_USER, OTHER_SECRET],
]);

type StartTls = "advertise" | "hidden" | "refuse" | "broken";
type ServerOptions = {
  certificate: "trusted" | "untrusted" | "wrong-name" | "private";
  startTls?: StartTls;
  implicit?: boolean;
};
type SmtpEvent = {
  type: "starttls" | "tls" | "auth" | "mail" | "message";
  secure: boolean;
  user?: string;
  accepted?: boolean;
  sni?: string;
};

const directory = mkdtempSync(path.join(os.tmpdir(), "smtp-security-"));
const openssl = (command: string) =>
  execFileSync("openssl", command.split(" "), {
    cwd: directory,
    stdio: "ignore",
  });
const newKey = "-newkey rsa:2048 -nodes -days 1";

function issue(name: string, san: string, authority: string | null) {
  if (authority) {
    writeFileSync(path.join(directory, `${name}.ext`), `subjectAltName=${san}`);
    openssl(
      `req ${newKey} -keyout ${name}.key -out ${name}.csr -subj /CN=${name}`,
    );
    openssl(
      `x509 -req -in ${name}.csr -CA ${authority}.crt -CAkey ${authority}.key -set_serial ${Date.now()} -days 1 -extfile ${name}.ext -out ${name}.crt`,
    );
  } else {
    openssl(
      `req -x509 ${newKey} -keyout ${name}.key -out ${name}.crt -subj /CN=${name} -addext subjectAltName=${san}`,
    );
  }
  return {
    key: readFileSync(path.join(directory, `${name}.key`)),
    cert: readFileSync(path.join(directory, `${name}.crt`)),
  };
}

for (const authority of ["ca", "private"])
  openssl(
    `req -x509 ${newKey} -keyout ${authority}.key -out ${authority}.crt -subj /CN=${authority}-authority`,
  );
const PRIVATE_AUTHORITY = path.join(directory, "private.crt");
const CERTIFICATES = {
  trusted: issue("relay", `DNS:*.${DOMAIN}`, "ca"),
  "wrong-name": issue("other", "DNS:other.invalid", "ca"),
  untrusted: issue("self", `DNS:*.${DOMAIN}`, null),
  private: issue("internal", `DNS:*.${DOMAIN}`, "private"),
};
const defaultAuthorities = tls.getCACertificates("default");
tls.setDefaultCACertificates([
  ...defaultAuthorities,
  readFileSync(path.join(directory, "ca.crt"), "utf8"),
]);

// nodemailer only queries the DNS for a family the host has an interface for.
const HAS_IPV4 = Object.values(os.networkInterfaces())
  .flat()
  .some((address) => address && !address.internal && address.family === "IPv4");

// The relay name exists only in the hosts file: the DNS has no A or AAAA.
const dnsQueries: string[] = [];
const hostsLookups: string[] = [];
const publicRecords = new Map<string, string>();
const originalLookup = dns.lookup;
const originalResolve4 = dns.Resolver.prototype.resolve4;
const originalResolve6 = dns.Resolver.prototype.resolve6;
const fakeResolver = (
  family: "A" | "AAAA",
  original: (...args: never[]) => unknown,
) =>
  function (this: dns.Resolver, host: string, ...rest: unknown[]) {
    const callback = rest[rest.length - 1] as (
      error: Error | null,
      addresses?: string[],
    ) => void;
    if (!host.endsWith(`.${DOMAIN}`))
      return original.call(this, host as never, ...(rest as never[]));
    dnsQueries.push(`${family} ${host}`);
    const record = family === "A" ? publicRecords.get(host) : undefined;
    if (record) return process.nextTick(callback, null, [record]);
    const error = Object.assign(new Error(`query${family} ENOTFOUND ${host}`), {
      code: dns.NOTFOUND,
    });
    process.nextTick(callback, error);
  };
Object.assign(dns.Resolver.prototype, {
  resolve4: fakeResolver("A", originalResolve4 as never),
  resolve6: fakeResolver("AAAA", originalResolve6 as never),
});
Object.assign(dns, {
  lookup: (host: string, ...rest: unknown[]) => {
    const callback = rest[rest.length - 1] as (...args: unknown[]) => void;
    const options = rest.length > 1 ? (rest[0] as { all?: boolean }) : {};
    if (!host.endsWith(`.${DOMAIN}`))
      return (originalLookup as (...args: unknown[]) => void)(host, ...rest);
    hostsLookups.push(host);
    const address = host.startsWith("unreachable.") ? "192.0.2.1" : "127.0.0.1";
    if (options?.all)
      return process.nextTick(callback, null, [{ address, family: 4 }]);
    process.nextTick(callback, null, address, 4);
  },
});

// Port 465 cannot be bound without privileges: send it to the test server.
let implicitPort = 0;
const originalConnect = tls.connect;
Object.assign(tls, {
  connect: (...args: unknown[]) => {
    const options = args[0] as tls.ConnectionOptions;
    if (implicitPort && typeof options === "object" && options.port === 465)
      args[0] = { ...options, port: implicitPort };
    return (originalConnect as (...args: unknown[]) => tls.TLSSocket)(...args);
  },
});

// Everything the process prints is kept to look for credentials afterwards.
let printed = "";
for (const stream of [process.stdout, process.stderr]) {
  const write = stream.write.bind(stream) as (...args: unknown[]) => boolean;
  stream.write = ((chunk: unknown, ...rest: unknown[]) => {
    printed += String(chunk);
    return write(chunk, ...rest);
  }) as typeof stream.write;
}
const thrown: string[] = [];

async function startServer(options: ServerOptions) {
  const events: SmtpEvent[] = [];
  const sockets = new Set<net.Socket>();
  const context = CERTIFICATES[options.certificate];
  const startTls = options.startTls ?? "advertise";

  const session = (raw: net.Socket, startSecure: boolean) => {
    sockets.add(raw);
    raw.on("error", () => undefined);
    let socket: net.Socket = raw;
    let secure = startSecure;
    let user: string | undefined;
    let pendingLogin: string | null | undefined;
    let inData = false;
    let buffer = "";
    const reply = (line: string) => socket.write(`${line}\r\n`);
    const authenticate = (name: string | undefined, password: string) => {
      const accepted = !!name && ACCOUNTS.get(name) === password;
      events.push({ type: "auth", secure, user: name, accepted });
      if (accepted) user = name;
      reply(
        accepted
          ? "235 2.7.0 Authentication successful"
          : "535 5.7.8 Authentication failed",
      );
    };
    const onLine = (line: string) => {
      if (inData) {
        if (line === ".") {
          inData = false;
          events.push({ type: "message", secure, user });
          reply("250 2.0.0 Queued");
        }
        return;
      }
      if (pendingLogin === null) {
        pendingLogin = Buffer.from(line, "base64").toString();
        return reply("334 UGFzc3dvcmQ6");
      }
      if (pendingLogin !== undefined) {
        const name = pendingLogin;
        pendingLogin = undefined;
        return authenticate(name, Buffer.from(line, "base64").toString());
      }
      const [verb, ...args] = line.split(" ");
      switch (verb.toUpperCase()) {
        case "EHLO": {
          const lines = [`250-relay.${DOMAIN}`];
          if (!secure && startTls === "advertise") lines.push("250-STARTTLS");
          lines.push("250-AUTH PLAIN LOGIN", "250 8BITMIME");
          return reply(lines.join("\r\n"));
        }
        case "STARTTLS": {
          events.push({ type: "starttls", secure });
          if (startTls === "refuse")
            return reply("502 5.5.1 Command not implemented");
          reply("220 2.0.0 Ready to start TLS");
          raw.removeAllListeners("data");
          if (startTls === "broken") {
            raw.end("not a TLS record\r\n");
            return;
          }
          const upgraded = new tls.TLSSocket(raw, {
            isServer: true,
            secureContext: tls.createSecureContext(context),
            SNICallback: (name, done) => {
              events.push({ type: "tls", secure: true, sni: name });
              done(null, tls.createSecureContext(context));
            },
          });
          upgraded.on("error", () => undefined);
          upgraded.on("secure", () => {
            secure = true;
            socket = upgraded;
          });
          upgraded.on("data", onData);
          return;
        }
        case "AUTH": {
          const [mechanism, initial] = args;
          if (mechanism?.toUpperCase() === "PLAIN" && initial) {
            const [, name, password] = Buffer.from(initial, "base64")
              .toString()
              .split("\0");
            return authenticate(name, password);
          }
          if (mechanism?.toUpperCase() === "LOGIN") {
            pendingLogin = null;
            return reply("334 VXNlcm5hbWU6");
          }
          return reply("504 5.5.4 Unrecognized authentication type");
        }
        case "MAIL":
          events.push({ type: "mail", secure, user });
          return reply("250 2.1.0 Ok");
        case "RCPT":
          return reply("250 2.1.5 Ok");
        case "DATA":
          inData = true;
          return reply("354 End data with <CR><LF>.<CR><LF>");
        case "RSET":
        case "NOOP":
          return reply("250 2.0.0 Ok");
        case "QUIT":
          reply("221 2.0.0 Bye");
          return socket.end();
        default:
          return reply("502 5.5.2 Error: command not recognized");
      }
    };
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      let index: number;
      while ((index = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        onLine(line);
      }
    };
    socket.on("data", onData);
    reply(`220 relay.${DOMAIN} ESMTP`);
  };

  const server = options.implicit
    ? tls.createServer(
        {
          SNICallback: (name, done) => {
            events.push({ type: "tls", secure: true, sni: name });
            done(null, tls.createSecureContext(context));
          },
          ...context,
        },
        (socket) => session(socket, true),
      )
    : net.createServer((socket) => session(socket, false));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    events,
    types: () => events.map((event) => event.type),
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

let hostCounter = 0;
function mailer(port: number, settings: Record<string, unknown> = {}) {
  const host = `case-${++hostCounter}.${DOMAIN}`;
  const values: Record<string, unknown> = {
    "smtp.enabled": true,
    "smtp.email": "signature@example.test",
    "smtp.host": host,
    "smtp.port": port,
    "smtp.username": USER,
    "smtp.password": SECRET,
    "smtp.allowUnauthorizedCertificates": false,
    "general.appName": "PrivCloud",
    ...settings,
  };
  const email = new EmailService({
    get: (key: string) => values[key],
  } as never);
  return { email, host: String(values["smtp.host"]) };
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    thrown.push(String((error as Error).message));
    return error as InternalServerErrorException;
  }
  assert.fail("the delivery should have failed");
}

async function scenario(
  options: ServerOptions,
  settings: Record<string, unknown>,
  check: (
    server: Awaited<ReturnType<typeof startServer>>,
    email: EmailService,
    host: string,
  ) => Promise<void>,
) {
  const server = await startServer(options);
  const { email, host } = mailer(
    options.implicit ? 465 : server.port,
    settings,
  );
  if (options.implicit) implicitPort = server.port;
  try {
    await check(server, email, host);
  } finally {
    implicitPort = 0;
    await server.close();
  }
}

testCase("credentials require TLS unless the port is implicit TLS", () => {
  assert.deepEqual(smtpTransportSecurity(587, true), {
    secure: false,
    requireTLS: true,
  });
  assert.deepEqual(smtpTransportSecurity(25, true), {
    secure: false,
    requireTLS: true,
  });
  assert.deepEqual(smtpTransportSecurity(465, true), {
    secure: true,
    requireTLS: false,
  });
  assert.deepEqual(smtpTransportSecurity(25, false), {
    secure: false,
    requireTLS: false,
  });
});

testCase(
  "STARTTLS with a valid certificate authenticates inside TLS",
  async () => {
    await scenario(
      { certificate: "trusted" },
      {},
      async (server, email, host) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(server.types(), [
          "starttls",
          "tls",
          "auth",
          "mail",
          "message",
        ]);
        assert.equal(server.events[1].sni, host);
        assert.ok(server.events.slice(2).every((event) => event.secure));
        assert.equal(server.events[2].user, USER);
      },
    );
  },
);

testCase(
  "a server that does not offer STARTTLS never receives credentials",
  async () => {
    await scenario(
      { certificate: "trusted", startTls: "refuse" },
      {},
      async (server, email) => {
        const error = await rejection(
          email.sendSigningMail("signer@example.test", "Signature", "text"),
        );
        assert.ok(error instanceof InternalServerErrorException);
        assert.match(printed, /Email delivery failed: ETLS/);
        assert.deepEqual(server.types(), ["starttls"]);
      },
    );
  },
);

testCase(
  "a server that hides STARTTLS but supports it is still upgraded",
  async () => {
    await scenario(
      { certificate: "trusted", startTls: "hidden" },
      {},
      async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(server.types(), [
          "starttls",
          "tls",
          "auth",
          "mail",
          "message",
        ]);
        assert.ok(server.events.slice(2).every((event) => event.secure));
      },
    );
  },
);

testCase("a failed TLS negotiation stops before authentication", async () => {
  await scenario(
    { certificate: "trusted", startTls: "broken" },
    {},
    async (server, email) => {
      const error = await rejection(
        email.sendSigningMail("signer@example.test", "Signature", "text"),
      );
      assert.ok(error instanceof InternalServerErrorException);
      assert.deepEqual(server.types(), ["starttls"]);
    },
  );
});

testCase("an untrusted certificate stops before authentication", async () => {
  await scenario({ certificate: "untrusted" }, {}, async (server, email) => {
    const error = await rejection(
      email.sendSigningMail("signer@example.test", "Signature", "text"),
    );
    assert.ok(error instanceof InternalServerErrorException);
    assert.ok(!server.types().includes("auth"));
    assert.ok(!server.types().includes("mail"));
  });
});

testCase(
  "a certificate for another name stops before authentication",
  async () => {
    await scenario({ certificate: "wrong-name" }, {}, async (server, email) => {
      const error = await rejection(
        email.sendSigningMail("signer@example.test", "Signature", "text"),
      );
      assert.ok(error instanceof InternalServerErrorException);
      assert.ok(!server.types().includes("auth"));
      assert.ok(!server.types().includes("mail"));
    });
  },
);

testCase(
  "the unverified certificate option is ignored once credentials are set",
  async () => {
    await scenario(
      { certificate: "untrusted" },
      { "smtp.allowUnauthorizedCertificates": true },
      async (server, email) => {
        const error = await rejection(
          email.sendSigningMail("signer@example.test", "Signature", "text"),
        );
        assert.ok(error instanceof InternalServerErrorException);
        assert.match(
          printed,
          /Email delivery failed: ESOCKET DEPTH_ZERO_SELF_SIGNED_CERT/,
        );
        assert.ok(!server.types().includes("auth"));
      },
    );
  },
);

testCase(
  "a relay without credentials may still skip verification",
  async () => {
    await scenario(
      { certificate: "untrusted" },
      {
        "smtp.allowUnauthorizedCertificates": true,
        "smtp.username": "",
        "smtp.password": "",
      },
      async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(server.types(), [
          "starttls",
          "tls",
          "mail",
          "message",
        ]);
      },
    );
  },
);

testCase(
  "a private authority from SMTP_TLS_CA_FILE keeps verification on",
  async () => {
    await scenario({ certificate: "private" }, {}, async (server, email) => {
      const error = await rejection(
        email.sendSigningMail("signer@example.test", "Signature", "text"),
      );
      assert.ok(error instanceof InternalServerErrorException);
      assert.ok(!server.types().includes("auth"));
    });
    process.env[SMTP_CA_FILE_ENV] = PRIVATE_AUTHORITY;
    try {
      await scenario({ certificate: "private" }, {}, async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(server.types(), [
          "starttls",
          "tls",
          "auth",
          "mail",
          "message",
        ]);
        assert.ok(server.events.slice(2).every((event) => event.secure));
      });
      await scenario(
        { certificate: "untrusted" },
        {},
        async (server, email) => {
          await rejection(
            email.sendSigningMail("signer@example.test", "Signature", "text"),
          );
          assert.ok(!server.types().includes("auth"));
        },
      );
    } finally {
      delete process.env[SMTP_CA_FILE_ENV];
    }
  },
);

testCase("an unreadable SMTP_TLS_CA_FILE stops sending", async () => {
  process.env[SMTP_CA_FILE_ENV] = path.join(directory, "missing.crt");
  try {
    await scenario({ certificate: "trusted" }, {}, async (server, email) => {
      const error = await rejection(
        email.sendSigningMail("signer@example.test", "Signature", "text"),
      );
      assert.ok(error instanceof InternalServerErrorException);
      assert.equal(error.message, "SMTP configuration error");
      assert.deepEqual(server.events, []);
      const test = await rejection(email.sendTestMail("admin@example.test"));
      assert.equal(
        test.message,
        "Failed to send test email (signature account: SMTP configuration error)",
      );
    });
  } finally {
    delete process.env[SMTP_CA_FILE_ENV];
  }
});

testCase("a stored unsafe combination is reported at startup", async () => {
  const before = printed.length;
  const { email } = mailer(25, { "smtp.allowUnauthorizedCertificates": true });
  email.onApplicationBootstrap();
  assert.ok(
    printed
      .slice(before)
      .includes("the unverified certificates option is ignored"),
  );
  const quiet = printed.length;
  mailer(25, {
    "smtp.allowUnauthorizedCertificates": true,
    "smtp.username": "",
    "smtp.password": "",
  }).email.onApplicationBootstrap();
  assert.ok(
    !printed.slice(quiet).includes("the unverified certificates option"),
  );
});

testCase(
  "saving unverified certificates with credentials is refused",
  async () => {
    const row = (name: string, type: string, value: string | null) => ({
      category: "smtp",
      name,
      type,
      value,
      defaultValue: type === "boolean" ? "false" : "",
      obscured: false,
      secret: true,
      locked: false,
      experimental: false,
      order: 0,
    });
    const rows = [
      row("enabled", "boolean", "true"),
      row("allowUnauthorizedCertificates", "boolean", "true"),
      row("host", "string", "relay.example.test"),
      row("username", "string", USER),
      row("password", "string", SECRET),
      row("generalEmail", "string", null),
      row("generalUsername", "string", null),
    ];
    const writes: unknown[] = [];
    const prisma = {
      config: {
        findUnique: async ({
          where,
        }: {
          where: { name_category: { name: string } };
        }) => rows.find((item) => item.name === where.name_category.name),
        findMany: async () => rows,
        update: async (update: unknown) => {
          writes.push(update);
          return rows[0];
        },
      },
      $transaction: async (run: (tx: unknown) => Promise<unknown>) =>
        run({
          config: {
            update: async (update: unknown) => {
              writes.push(update);
              return rows[0];
            },
          },
        }),
    };
    const config = new ConfigService(rows as never, prisma as never);
    const refused = await rejection(
      config.updateMany([{ key: "smtp.host", value: "relay2.example.test" }]),
    );
    assert.match(refused.message, /SMTP_TLS_CA_FILE/);
    assert.deepEqual(writes, []);
    await rejection(
      config.updateMany([
        { key: "smtp.allowUnauthorizedCertificates", value: true },
        { key: "smtp.username", value: "" },
      ]),
    );
    await config.updateMany([
      { key: "smtp.allowUnauthorizedCertificates", value: false },
    ]);
    assert.equal(writes.length, 1);
    await config.updateMany([
      { key: "smtp.username", value: "" },
      { key: "smtp.password", value: "" },
    ]);
    assert.equal(writes.length, 3);
  },
);
testCase("port 465 uses implicit TLS without STARTTLS", async () => {
  await scenario(
    { certificate: "trusted", implicit: true },
    {},
    async (server, email, host) => {
      await email.sendSigningMail("signer@example.test", "Signature", "text");
      assert.deepEqual(server.types(), ["tls", "auth", "mail", "message"]);
      assert.equal(server.events[0].sni, host);
      assert.ok(server.events.every((event) => event.secure));
    },
  );
});

testCase("port 465 refuses a certificate for another name", async () => {
  await scenario(
    { certificate: "wrong-name", implicit: true },
    {},
    async (server, email) => {
      const error = await rejection(
        email.sendSigningMail("signer@example.test", "Signature", "text"),
      );
      assert.ok(error instanceof InternalServerErrorException);
      assert.ok(!server.types().includes("auth"));
    },
  );
});

testCase(
  "valid credentials are accepted and invalid ones are a permanent failure",
  async () => {
    await scenario({ certificate: "trusted" }, {}, async (server, email) => {
      await email.sendSigningMail("signer@example.test", "Signature", "text");
      assert.equal(
        server.events.find((event) => event.type === "auth")?.accepted,
        true,
      );
    });
    await scenario(
      { certificate: "trusted" },
      { "smtp.password": `${SECRET}-wrong` },
      async (server, email) => {
        const error = await rejection(
          email.sendSigningMail("signer@example.test", "Signature", "text"),
        );
        assert.ok(error instanceof InternalServerErrorException);
        assert.match(printed, /Email delivery failed: EAUTH/);
        const auth = server.events.find((event) => event.type === "auth");
        assert.equal(auth?.accepted, false);
        assert.equal(auth?.secure, true);
        assert.ok(!server.types().includes("mail"));
      },
    );
  },
);

testCase(
  "a relay without credentials keeps working without STARTTLS",
  async () => {
    await scenario(
      { certificate: "trusted", startTls: "refuse" },
      { "smtp.username": "", "smtp.password": "" },
      async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(server.types(), ["mail", "message"]);
      },
    );
  },
);

testCase(
  "a name only in the hosts file resolves without A or AAAA records",
  async () => {
    await scenario(
      { certificate: "trusted" },
      {},
      async (server, email, host) => {
        dnsQueries.length = 0;
        hostsLookups.length = 0;
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.deepEqual(hostsLookups, [host]);
        if (HAS_IPV4) assert.ok(dnsQueries.includes(`A ${host}`));
        assert.ok(dnsQueries.every((query) => query.endsWith(` ${host}`)));
        assert.equal(server.events[1].sni, host);
      },
    );
  },
);

testCase("a public A record takes precedence over the hosts file", async () => {
  if (!HAS_IPV4) return;
  const server = await startServer({ certificate: "trusted" });
  const host = `unreachable.${DOMAIN}`;
  publicRecords.set(host, "127.0.0.1");
  const { email } = mailer(server.port, { "smtp.host": host });
  try {
    await email.sendSigningMail("signer@example.test", "Signature", "text");
    assert.equal(server.events[1].sni, host);
  } finally {
    publicRecords.delete(host);
    await server.close();
  }
});

testCase(
  "signature and general transports each authenticate inside TLS",
  async () => {
    await scenario(
      { certificate: "trusted" },
      {
        "smtp.generalEmail": "noreply@example.test",
        "smtp.generalUsername": OTHER_USER,
        "smtp.generalPassword": OTHER_SECRET,
      },
      async (server, email) => {
        await email.sendTestMail("admin@example.test");
        const auths = server.events.filter((event) => event.type === "auth");
        assert.deepEqual(
          auths.map((event) => [event.user, event.secure, event.accepted]),
          [
            [USER, true, true],
            [OTHER_USER, true, true],
          ],
        );
        assert.equal(
          server.events.filter((event) => event.type === "message").length,
          2,
        );
        assert.notEqual(
          email.getTransporter("signing"),
          email.getTransporter("general"),
        );
      },
    );
  },
);

testCase(
  "the test button checks every account and names the failing one",
  async () => {
    await scenario(
      { certificate: "trusted" },
      {
        "smtp.password": `${SECRET}-wrong`,
        "smtp.generalEmail": "noreply@example.test",
        "smtp.generalUsername": OTHER_USER,
        "smtp.generalPassword": OTHER_SECRET,
      },
      async (server, email) => {
        const error = await rejection(email.sendTestMail("admin@example.test"));
        assert.equal(
          error.message,
          "Failed to send test email (signature account: EAUTH 535)",
        );
        assert.equal(
          server.events.filter((event) => event.type === "message").length,
          1,
        );
        assert.equal(
          server.events.find((event) => event.type === "message")?.user,
          OTHER_USER,
        );
      },
    );
    await scenario(
      { certificate: "trusted", startTls: "refuse" },
      {},
      async (server, email) => {
        const error = await rejection(email.sendTestMail("admin@example.test"));
        assert.equal(
          error.message,
          "Failed to send test email (signature account: ETLS 502)",
        );
        assert.deepEqual(server.types(), ["starttls"]);
      },
    );
  },
);

function smtpSettingsStore() {
  const row = (name: string, type: string, value: string | null) => ({
    category: "smtp",
    name,
    type,
    value,
    defaultValue: type === "boolean" ? "false" : type === "number" ? "0" : "",
    obscured: false,
    secret: true,
    locked: false,
    experimental: false,
    order: 0,
  });
  const rows = [
    row("enabled", "boolean", "true"),
    row("allowUnauthorizedCertificates", "boolean", "true"),
    row("host", "string", "relay.example.test"),
    row("port", "number", "587"),
    row("username", "string", USER),
    row("password", "string", SECRET),
    row("generalEmail", "string", null),
    row("generalUsername", "string", null),
  ];
  const writes: unknown[] = [];
  const write = async (update: unknown) => {
    writes.push(update);
    return rows[0];
  };
  const prisma = {
    config: {
      findUnique: async ({
        where,
      }: {
        where: { name_category: { name: string } };
      }) => rows.find((item) => item.name === where.name_category.name),
      findMany: async () => rows,
      update: write,
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) =>
      run({ config: { update: write } }),
  };
  return {
    config: new ConfigService(rows as never, prisma as never),
    writes,
  };
}

function configController(config: ConfigService, consume: () => Promise<void>) {
  return Object.assign(Object.create(ConfigController.prototype), {
    configService: config,
    stepUp: { consume },
  }) as ConfigController;
}

testCase(
  "a refused value does not spend the identity confirmation",
  async () => {
    const { config, writes } = smtpSettingsStore();
    const spent: string[] = [];
    const controller = configController(config, async () => {
      spent.push("config.update");
    });
    const admin = { id: "admin" } as never;
    await rejection(
      controller.updateMany(
        [{ key: "smtp.port", value: 2588 }] as never,
        admin,
        {} as never,
      ),
    );
    await rejection(
      controller.updateMany(
        [{ key: "smtp.port", value: "not a number" }] as never,
        admin,
        {} as never,
      ),
    );
    assert.deepEqual(spent, []);
    assert.deepEqual(writes, []);
    await controller.updateMany(
      [{ key: "smtp.allowUnauthorizedCertificates", value: false }] as never,
      admin,
      {} as never,
    );
    assert.deepEqual(spent, ["config.update"]);
    assert.equal(writes.length, 1);
  },
);

testCase("a refused confirmation still blocks a valid save", async () => {
  const { config, writes } = smtpSettingsStore();
  const controller = configController(config, async () => {
    throw new ForbiddenException("Confirm your identity to continue");
  });
  const error = await rejection(
    controller.updateMany(
      [{ key: "smtp.allowUnauthorizedCertificates", value: false }] as never,
      { id: "admin" } as never,
      {} as never,
    ),
  );
  assert.ok(error instanceof ForbiddenException);
  assert.deepEqual(writes, []);
});

testCase("a batch with one invalid value writes nothing", async () => {
  const { config, writes } = smtpSettingsStore();
  await rejection(
    config.updateMany([
      { key: "smtp.allowUnauthorizedCertificates", value: false },
      { key: "smtp.host", value: "relay2.example.test" },
      { key: "smtp.port", value: "not a number" },
    ]),
  );
  await rejection(
    config.updateMany([
      { key: "smtp.allowUnauthorizedCertificates", value: false },
      { key: "smtp.unknown", value: "x" },
    ]),
  );
  assert.deepEqual(writes, []);
  await config.updateMany([
    { key: "smtp.allowUnauthorizedCertificates", value: false },
    { key: "smtp.host", value: "relay2.example.test" },
  ]);
  assert.equal(writes.length, 2);
});

testCase(
  "SMTP_TLS_CA_FILE adds to the usual authorities instead of replacing them",
  async () => {
    const usual = tls.getCACertificates("default");
    process.env[SMTP_CA_FILE_ENV] = PRIVATE_AUTHORITY;
    try {
      const authorities = smtpCertificateAuthorities() ?? [];
      const fingerprint = (pem: string) =>
        new X509Certificate(pem).fingerprint256;
      const trusted = new Set(authorities.map(fingerprint));
      for (const root of tls.rootCertificates)
        assert.ok(trusted.has(fingerprint(root)));
      for (const certificate of usual)
        assert.ok(trusted.has(fingerprint(certificate)));
      assert.equal(
        authorities[authorities.length - 1],
        readFileSync(PRIVATE_AUTHORITY, "utf8"),
      );
      await scenario({ certificate: "trusted" }, {}, async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.ok(server.types().includes("message"));
      });
      await scenario({ certificate: "private" }, {}, async (server, email) => {
        await email.sendSigningMail("signer@example.test", "Signature", "text");
        assert.ok(server.types().includes("message"));
      });
    } finally {
      delete process.env[SMTP_CA_FILE_ENV];
    }
  },
);

testCase("the test button says when SMTP is disabled", async () => {
  const { email } = mailer(25, { "smtp.enabled": false });
  const error = await rejection(email.sendTestMail("admin@example.test"));
  assert.equal(
    error.message,
    "Failed to send test email (signature account: SMTP is disabled)",
  );
});

testCase("no credential appears in logs or errors", () => {
  const encoded = (value: string) => Buffer.from(value).toString("base64");
  const forbidden = [
    SECRET,
    OTHER_SECRET,
    `${SECRET}-wrong`,
    USER,
    OTHER_USER,
    encoded(SECRET),
    encoded(`\0${USER}\0${SECRET}`),
    encoded(`\0${USER}\0${SECRET}-wrong`),
    encoded(`\0${OTHER_USER}\0${OTHER_SECRET}`),
  ];
  assert.ok(printed.includes("Email delivery failed"));
  assert.ok(printed.includes("Test email delivery failed"));
  for (const text of [printed, ...thrown])
    for (const value of forbidden) assert.ok(!text.includes(value));
});

void run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    tls.setDefaultCACertificates(defaultAuthorities);
    Object.assign(dns, { lookup: originalLookup });
    Object.assign(dns.Resolver.prototype, {
      resolve4: originalResolve4,
      resolve6: originalResolve6,
    });
    Object.assign(tls, { connect: originalConnect });
    rmSync(directory, { recursive: true, force: true });
  });
