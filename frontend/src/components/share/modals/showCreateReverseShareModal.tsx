import "@mantine/core/styles/Accordion.css";
import "@mantine/core/styles/Switch.css";
import {
  Accordion,
  Button,
  Checkbox,
  Grid,
  Group,
  NumberInput,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { yupResolver } from "mantine-form-yup-resolver";
import { useModals } from "@mantine/modals";
import { getCookie, setCookie } from "cookies-next";
import { FormattedMessage } from "react-intl";
import * as yup from "yup";
import useTranslate, {
  translateOutsideContext,
} from "../../../hooks/useTranslate.hook";
import shareService from "../../../services/share.service";
import { Timespan } from "../../../types/timespan.type";
import { getExpirationPreview } from "../../../utils/date.util";
import toast from "../../../utils/toast.util";
import FileSizeInput from "../../core/FileSizeInput";
import showCompletedReverseShareModal from "./showCompletedReverseShareModal";
import ShareDurationField, {
  ShareDurationLimit,
  shareDurationDefaults,
  shareDurationError,
  shareDurationValue,
} from "../ShareDurationField";
import {
  generateEncryptionKey,
  exportKeyToBase64,
  importKeyFromBase64,
  getUserKey,
  wrapReverseShareKey,
} from "../../../utils/crypto.util";
import { encryptReverseShareName } from "../../../utils/fileMetadata.util";
import { contentPolicy } from "../../../utils/contentPolicy.util";

// Absolute ceiling accepted by the API, unlimited accounts included.
const MAX_REVERSE_SHARE_SIZE = 250_000_000_000;

const showCreateReverseShareModal = (
  modals: ReturnType<typeof useModals>,
  showSendEmailNotificationOption: boolean,
  maxExpiration: Timespan,
  getReverseShares: () => void,
  planMaxShareSize?: number,
  encryptName = false,
  durationLimit: ShareDurationLimit = {
    allowNever: false,
    allowYears: false,
    max: null,
  },
) => {
  const t = translateOutsideContext();
  return modals.openModal({
    title: t("account.reverseShares.modal.title"),
    children: (
      <Body
        showSendEmailNotificationOption={showSendEmailNotificationOption}
        getReverseShares={getReverseShares}
        maxExpiration={maxExpiration}
        planMaxShareSize={planMaxShareSize}
        encryptName={encryptName}
        durationLimit={durationLimit}
      />
    ),
  });
};

const Body = ({
  getReverseShares,
  showSendEmailNotificationOption,
  maxExpiration: _maxExpiration,
  planMaxShareSize,
  encryptName,
  durationLimit,
}: {
  getReverseShares: () => void;
  showSendEmailNotificationOption: boolean;
  maxExpiration: Timespan;
  planMaxShareSize?: number;
  /** FILE_META_V1: the name of an E2E link is encrypted with its K_rs. */
  encryptName: boolean;
  durationLimit: ShareDurationLimit;
}) => {
  const modals = useModals();
  const t = useTranslate();

  const form = useForm({
    initialValues: {
      linkType: "limited" as "personal" | "limited",
      name: undefined,
      maxShareSize: Math.min(
        planMaxShareSize || 104857600,
        MAX_REVERSE_SHARE_SIZE,
      ),
      maxUseCount: 1,
      sendEmailNotification: false,
      expiration_num: 1,
      expiration_unit: "-days",
      never_expires: false,
      simplified: !!(getCookie("reverse-share.simplified") ?? false),
      publicAccess: !!(getCookie("reverse-share.public-access") ?? true),
      ...shareDurationDefaults(null),
    },
    validate: yupResolver(
      yup.object().shape({
        name: yup
          .string()
          .transform((value) => value || undefined)
          .min(3, t("common.error.too-short", { length: 3 }))
          .max(90, t("common.error.too-long", { length: 90 })),
        maxUseCount: yup
          .number()
          .typeError(t("common.error.invalid-number"))
          .min(1, t("common.error.number-too-small", { min: 1 }))
          .max(1000, t("common.error.number-too-large", { max: 1000 }))
          .required(t("common.error.field-required")),
      }),
    ),
  });

  const onSubmit = form.onSubmit(async (values) => {
    // remember simplified and publicAccess in cookies
    setCookie("reverse-share.simplified", values.simplified);
    setCookie("reverse-share.public-access", values.publicAccess);

    const durationError = shareDurationError(values, durationLimit, t);
    if (durationError) {
      form.setFieldError("maxDurationNum", durationError);
      return;
    }

    const isPersonal = values.linkType === "personal";
    const isPermanent = isPersonal || values.never_expires;

    // RS link expiration is independent from share.maxExpiration.
    // No client-side validation against maxExpiration for RS links.

    // ---- E2E : générer K_rs et chiffrer avec K_master ----
    let rsKeyEncoded: string | null = null;
    let wrappedKey: string | undefined;
    let encryptedName: string | undefined;
    const masterKeyEncoded = getUserKey();

    if (masterKeyEncoded) {
      try {
        const rsKey = await generateEncryptionKey({
          v2Floor: contentPolicy().v2Floor,
        });
        rsKeyEncoded = await exportKeyToBase64(rsKey);
        const masterKey = await importKeyFromBase64(masterKeyEncoded);
        wrappedKey = await wrapReverseShareKey(rsKey, masterKey);
        if (encryptName && values.name) {
          encryptedName = await encryptReverseShareName(rsKey, values.name);
        }
      } catch {
        console.error(
          "Erreur lors de la génération de la clé E2E reverse share",
        );
        toast.error(t("account.reverseShares.error.encryption"));
        return;
      }
    }

    shareService
      .createReverseShare({
        ...values,
        maxUseCount: isPersonal ? 1000 : values.maxUseCount,
        shareExpiration: isPermanent
          ? "never"
          : values.expiration_num + values.expiration_unit,
        maxShareDuration: shareDurationValue(values, durationLimit),
        maxShareSize: values.maxShareSize.toString(),
        encryptedReverseShareKey: wrappedKey,
        ...(encryptedName && { name: undefined, encryptedName }),
      })
      .then(({ link }) => {
        const finalLink = rsKeyEncoded ? `${link}#key=${rsKeyEncoded}` : link;
        modals.closeAll();
        showCompletedReverseShareModal(modals, finalLink, getReverseShares);
      })
      .catch(toast.axiosError);
  });

  return (
    <Group>
      <form onSubmit={onSubmit}>
        <Stack align="stretch">
          <Select
            label={t("account.reverseShares.modal.link-type.label")}
            description={t("account.reverseShares.modal.link-type.description")}
            data={[
              {
                value: "personal",
                label: t("account.reverseShares.modal.link-type.personal"),
              },
              {
                value: "limited",
                label: t("account.reverseShares.modal.link-type.limited"),
              },
            ]}
            {...form.getInputProps("linkType")}
          />
          {form.values.linkType === "limited" && (
            <div>
              <Grid align={form.errors.expiration_num ? "center" : "flex-end"}>
                <Grid.Col span={{ base: 12, xs: 6 }}>
                  <NumberInput
                    min={1}
                    max={99999}
                    decimalScale={0}
                    variant="filled"
                    label={t("account.reverseShares.modal.expiration.label")}
                    disabled={form.values.never_expires}
                    {...form.getInputProps("expiration_num")}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, xs: 6 }}>
                  <Select
                    {...form.getInputProps("expiration_unit")}
                    disabled={form.values.never_expires}
                    data={[
                      // Set the label to singular if the number is 1, else plural
                      {
                        value: "-minutes",
                        label:
                          form.values.expiration_num == 1
                            ? t("upload.modal.expires.minute-singular")
                            : t("upload.modal.expires.minute-plural"),
                      },
                      {
                        value: "-hours",
                        label:
                          form.values.expiration_num == 1
                            ? t("upload.modal.expires.hour-singular")
                            : t("upload.modal.expires.hour-plural"),
                      },
                      {
                        value: "-days",
                        label:
                          form.values.expiration_num == 1
                            ? t("upload.modal.expires.day-singular")
                            : t("upload.modal.expires.day-plural"),
                      },
                      {
                        value: "-weeks",
                        label:
                          form.values.expiration_num == 1
                            ? t("upload.modal.expires.week-singular")
                            : t("upload.modal.expires.week-plural"),
                      },
                      {
                        value: "-months",
                        label:
                          form.values.expiration_num == 1
                            ? t("upload.modal.expires.month-singular")
                            : t("upload.modal.expires.month-plural"),
                      },
                      ...(durationLimit.allowYears
                        ? [
                            {
                              value: "-years",
                              label:
                                form.values.expiration_num == 1
                                  ? t("upload.modal.expires.year-singular")
                                  : t("upload.modal.expires.year-plural"),
                            },
                          ]
                        : []),
                    ]}
                  />
                </Grid.Col>
              </Grid>
              <Checkbox
                mt="xs"
                label={t("upload.modal.expires.never-long")}
                {...form.getInputProps("never_expires", { type: "checkbox" })}
              />
              <Text
                mt="sm"
                fs="italic"
                size="xs"
                style={{
                  color: "var(--mantine-color-gray-6)",
                }}
              >
                {getExpirationPreview(
                  {
                    expiresOn: t("account.reverseShare.expires-on"),
                    neverExpires: t("account.reverseShare.never-expires"),
                  },
                  form,
                )}
              </Text>
            </div>
          )}
          <ShareDurationField form={form} limit={durationLimit} />
          <FileSizeInput
            label={t("account.reverseShares.modal.max-size.label")}
            value={form.values.maxShareSize}
            onChange={(number) => form.setFieldValue("maxShareSize", number)}
          />
          {form.values.linkType !== "personal" && (
            <NumberInput
              min={1}
              max={1000}
              decimalScale={0}
              variant="filled"
              label={t("account.reverseShares.modal.max-use.label")}
              description={t("account.reverseShares.modal.max-use.description")}
              {...form.getInputProps("maxUseCount")}
            />
          )}
          {/* Note: when E2E encryption is active, the backend enforces
             private access regardless of this flag (shareSecurity.guard.ts).
             The toggle remains available so the creator can mark a reverse
             share as public or private -- useful for web-server-level
             (e.g. nginx) IP-based access restrictions on specific URIs. */}
          <Switch
            mt="xs"
            labelPosition="left"
            label={t("account.reverseShares.modal.public-access")}
            description={t(
              "account.reverseShares.modal.public-access.description",
            )}
            {...form.getInputProps("publicAccess", {
              type: "checkbox",
            })}
          />
          <Accordion>
            <Accordion.Item
              value="description"
              style={{ borderBottom: "none" }}
            >
              <Accordion.Control>
                <FormattedMessage id="account.reverseShares.modal.additional-options.title" />
              </Accordion.Control>
              <Accordion.Panel>
                <Stack align="stretch">
                  <TextInput
                    variant="filled"
                    placeholder={t(
                      "account.reverseShares.modal.name.placeholder",
                    )}
                    label={t("account.reverseShares.modal.name.label")}
                    description={t(
                      "account.reverseShares.modal.name.description",
                    )}
                    {...form.getInputProps("name")}
                  />
                  {showSendEmailNotificationOption && (
                    <Switch
                      mt="xs"
                      labelPosition="left"
                      label={t("account.reverseShares.modal.send-email")}
                      description={t(
                        "account.reverseShares.modal.send-email.description",
                      )}
                      {...form.getInputProps("sendEmailNotification", {
                        type: "checkbox",
                      })}
                    />
                  )}
                  <Switch
                    mt="xs"
                    labelPosition="left"
                    label={t("account.reverseShares.modal.simplified")}
                    description={t(
                      "account.reverseShares.modal.simplified.description",
                    )}
                    {...form.getInputProps("simplified", {
                      type: "checkbox",
                    })}
                  />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
          <Button mt="md" type="submit">
            <FormattedMessage id="common.button.create" />
          </Button>
        </Stack>
      </form>
    </Group>
  );
};

export default showCreateReverseShareModal;
