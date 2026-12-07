import "@mantine/core/styles/Accordion.css";
import {
  Accordion,
  Alert,
  Button,
  Checkbox,
  Grid,
  Group,
  MultiSelect,
  NumberInput,
  PasswordInput,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { yupResolver } from "mantine-form-yup-resolver";
import { useModals } from "@mantine/modals";
import dayjs from "../../../utils/dayjs";
import { ManipulateType } from "dayjs";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TbAlertCircle } from "react-icons/tb";
import { FormattedMessage } from "react-intl";
import { useQuery } from "@tanstack/react-query";
import * as yup from "yup";
import AltchaCaptcha from "../../captcha/AltchaCaptcha";
import type { AltchaWidgetHandle } from "../../captcha/AltchaWidget";
import { useAltchaSettings } from "../../../hooks/altcha.hook";
import useTranslate, {
  translateOutsideContext,
} from "../../../hooks/useTranslate.hook";
import shareService from "../../../services/share.service";
import teamService from "../../../services/team.service";
import { normalizeRecipientEmails } from "../../../utils/shareRecipient.util";
import { FileUpload } from "../../../types/File.type";
import { CreateShare } from "../../../types/share.type";
import { getExpirationPreview } from "../../../utils/date.util";
import toast from "../../../utils/toast.util";
import { Timespan } from "../../../types/timespan.type";
import useConfig from "../../../hooks/config.hook";

const showCreateUploadModal = (
  modals: ReturnType<typeof useModals>,
  options: {
    isUserSignedIn: boolean;
    isReverseShare: boolean;
    allowUnauthenticatedShares: boolean;
    enableEmailRecepients: boolean;
    enableE2EKeyEmailSharing: boolean;
    userHasE2E: boolean;
    maxExpiration: Timespan;
    isAdmin?: boolean;
    anonymousMaxExpiration: Timespan;
    shareIdLength: number;
    simplified: boolean;
    captchaEnabled?: boolean;
    preselectedTeamFolderId?: string;
    teamFileRequestId?: string;
    /** The request sets how long the files stay. */
    fixedLifetime?: boolean;
  },
  files: FileUpload[],
  uploadCallback: (_createShare: CreateShare, _files: FileUpload[]) => void,
  pastRecipients: string[] = [],
) => {
  const t = translateOutsideContext();

  if (options.simplified) {
    return modals.openModal({
      title: t("upload.modal.title"),
      children: (
        <SimplifiedCreateUploadModalModal
          options={options}
          files={files}
          uploadCallback={uploadCallback}
        />
      ),
    });
  }

  return modals.openModal({
    title: t("upload.modal.title"),
    children: (
      <CreateUploadModalBody
        options={options}
        files={files}
        uploadCallback={uploadCallback}
        pastRecipients={pastRecipients}
      />
    ),
  });
};

// The server refuses a shorter link on a share without password.
const MIN_OPEN_SHARE_ID_LENGTH = 8;

const generateShareId = (length: number = 16) => {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const target = Math.max(length, MIN_OPEN_SHARE_ID_LENGTH);
  let result = "";
  while (result.length < target) {
    for (const byte of crypto.getRandomValues(new Uint8Array(target))) {
      // 248 is the largest multiple of 62 below 256: no modulo bias.
      if (byte < 248 && result.length < target) result += chars[byte % 62];
    }
  }
  return result;
};

const generateAvailableLink = async (
  shareIdLength: number,
  times: number = 10,
): Promise<string> => {
  if (times <= 0) {
    throw new Error("Could not generate available link");
  }
  const _link = generateShareId(shareIdLength);
  if (!(await shareService.isShareIdAvailable(_link))) {
    return await generateAvailableLink(shareIdLength, times - 1);
  } else {
    return _link;
  }
};

const CreateUploadModalBody = ({
  uploadCallback,
  files,
  options,
  pastRecipients = [],
}: {
  files: FileUpload[];
  uploadCallback: (_createShare: CreateShare, _files: FileUpload[]) => void;
  options: {
    isUserSignedIn: boolean;
    isReverseShare: boolean;
    allowUnauthenticatedShares: boolean;
    enableEmailRecepients: boolean;
    userHasE2E: boolean;
    enableE2EKeyEmailSharing: boolean;
    maxExpiration: Timespan;
    isAdmin?: boolean;
    anonymousMaxExpiration: Timespan;
    shareIdLength: number;
    captchaEnabled?: boolean;
    preselectedTeamFolderId?: string;
    teamFileRequestId?: string;
    /** The request sets how long the files stay. */
    fixedLifetime?: boolean;
  };
  pastRecipients?: string[];
}) => {
  const modals = useModals();
  const config = useConfig();
  const t = useTranslate();
  const altcha = useAltchaSettings();

  const captchaRef = useRef<AltchaWidgetHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const showCaptcha = !options.isUserSignedIn && !!options.captchaEnabled;
  const expirationLimit =
    !options.isUserSignedIn && options.anonymousMaxExpiration.value !== 0
      ? options.anonymousMaxExpiration
      : options.maxExpiration;

  const handleCaptchaExpire = () => setCaptchaToken(null);
  const handleCaptchaError = () => {
    setCaptchaToken(null);
    captchaRef.current?.reset();
  };

  const resolveCaptchaToken = async () => {
    if (!showCaptcha) return undefined;
    if (captchaToken) return captchaToken;

    const result = await captchaRef.current?.verify();
    if (result?.payload) {
      setCaptchaToken(result.payload);
      return result.payload;
    }

    return undefined;
  };

  const [generatedLink] = useState(() =>
    generateShareId(options.shareIdLength),
  );
  // Asked as the modal opens rather than when Share is pressed, so the answer
  // is ready by then and the upload starts one round trip sooner. An edited
  // link is still checked on submit, and the server refuses an id taken in
  // the meantime.
  const generatedLinkCheck = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    generatedLinkCheck.current = shareService
      .isShareIdAvailable(generatedLink)
      .catch(() => false);
  }, [generatedLink]);
  const isLinkAvailable = async (link: string) =>
    (link === generatedLink && (await generatedLinkCheck.current)) ||
    shareService.isShareIdAvailable(link);

  const [showNotSignedInAlert, setShowNotSignedInAlert] = useState(true);

  const validationSchema = yup.object().shape({
    link: yup
      .string()
      .required(t("common.error.field-required"))
      .min(3, t("common.error.too-short", { length: 3 }))
      .max(50, t("common.error.too-long", { length: 50 }))
      .matches(new RegExp("^[a-zA-Z0-9_-]*$"), {
        message: t("upload.modal.link.error.invalid"),
      })
      .when(["password", "teamFolderId"], {
        is: (password?: string, teamFolderId?: string) =>
          !password && !teamFolderId,
        then: (schema) =>
          schema.min(
            MIN_OPEN_SHARE_ID_LENGTH,
            t("common.error.too-short", { length: MIN_OPEN_SHARE_ID_LENGTH }),
          ),
      }),
    name: yup
      .string()
      .transform((value) => value || undefined)
      .min(3, t("common.error.too-short", { length: 3 }))
      .max(90, t("common.error.too-long", { length: 90 })),
    password: yup
      .string()
      .transform((value) => value || undefined)
      .min(3, t("common.error.too-short", { length: 3 }))
      .max(90, t("common.error.too-long", { length: 90 })),
    maxViews: yup
      .number()
      .transform((value) => value || undefined)
      .min(1),
    senderName:
      !options.isUserSignedIn && !options.isReverseShare
        ? yup
            .string()
            .required(t("common.error.field-required"))
            .min(2, t("common.error.too-short", { length: 2 }))
            .max(100, t("common.error.too-long", { length: 100 }))
        : yup.string().optional(),
    senderEmail:
      !options.isUserSignedIn && !options.isReverseShare
        ? yup
            .string()
            .required(t("common.error.field-required"))
            .email(t("upload.modal.accordion.email.invalid-email"))
        : yup.string().optional(),
  });

  const [storedRecipients, setStoredRecipients] =
    useState<string[]>(pastRecipients);
  const [emailSearch, setEmailSearch] = useState("");

  // iOS contacts: force autocomplete="email" on Mantine's internal search
  // input so Safari's contact-picker keyboard button can pre-fill the field.
  // The attribute is set after mount via DOM access because Mantine v6 does
  // not expose a direct searchProps passthrough on MultiSelect.
  const recipientWrapperRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = recipientWrapperRef.current?.querySelector("input");
    if (input) {
      input.setAttribute("autocomplete", "email");
      // When iOS autofills via the contact picker it fires a native "input"
      // event rather than a React synthetic event.  Capture it here so the
      // email ends up in the form field.
      const handleNativeInput = (e: Event) => {
        const value = (e.target as HTMLInputElement).value.trim();
        if (value && value.match(/^\S+@\S+\.\S+$/)) {
          if (!storedRecipients.includes(value)) {
            setStoredRecipients((prev) => [...prev, value]);
          }
          form.setFieldValue("recipients", [...form.values.recipients, value]);
          form.setFieldError("recipients", null);
          (e.target as HTMLInputElement).value = "";
          setEmailSearch("");
        } else {
          setEmailSearch(value);
        }
      };
      input.addEventListener("change", handleNativeInput);
      return () => input.removeEventListener("change", handleNativeInput);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const recipientOptions = useMemo(() => {
    const options = [...storedRecipients];
    const trimmed = emailSearch.trim();
    if (
      trimmed &&
      trimmed.match(/^\S+@\S+\.\S+$/) &&
      !options.includes(trimmed)
    ) {
      options.push(trimmed);
    }
    return options;
  }, [storedRecipients, emailSearch]);

  const form = useForm({
    initialValues: {
      name: undefined,
      link: generatedLink,
      recipients: [] as string[],
      password: undefined,
      maxViews: undefined,
      description: undefined,
      expiration_num: 1,
      expiration_unit: "-days",
      never_expires: false,
      shareE2EKeyViaEmail: false,
      senderName: "",
      senderEmail: "",
      notifyOnDownload: false,
      teamFolderId:
        options.preselectedTeamFolderId || (undefined as string | undefined),
    },
    validate: yupResolver(validationSchema),
  });

  // Fetch team folders the user can write to (only when signed in & not reverse share)
  const { data: teamFolders } = useQuery({
    queryKey: ["teams", "writable-folders"],
    queryFn: () => teamService.getMyWritableFolders(),
    enabled: options.isUserSignedIn && !options.isReverseShare,
    staleTime: 120_000,
  });

  // Fetch user's teams to detect "has teams but no writable folders"
  const { data: myTeams } = useQuery({
    queryKey: ["teams", "my"],
    queryFn: () => teamService.getMyTeams(),
    enabled: options.isUserSignedIn && !options.isReverseShare,
    staleTime: 120_000,
  });

  const teamFolderOptions = useMemo(() => {
    if (!teamFolders?.length) return [];
    // Group folders by team name for better readability
    const grouped: Record<string, { value: string; label: string }[]> = {};
    for (const tf of teamFolders) {
      if (!grouped[tf.teamName]) grouped[tf.teamName] = [];
      grouped[tf.teamName].push({
        value: tf.folder.id,
        label: tf.folder.name,
      });
    }
    // If only one team, return flat list
    const teamNames = Object.keys(grouped);
    if (teamNames.length === 1) {
      return grouped[teamNames[0]].map((item) => ({
        value: item.value,
        label: `${teamNames[0]} / ${item.label}`,
      }));
    }
    // Multiple teams: return grouped format
    return teamNames.map((teamName) => ({
      group: teamName,
      items: grouped[teamName],
    }));
  }, [teamFolders]);

  const onSubmit = form.onSubmit(async (values) => {
    if (!(await isLinkAvailable(values.link))) {
      form.setFieldError("link", t("upload.modal.link.error.taken"));
    } else {
      const expirationString = form.values.never_expires
        ? "never"
        : form.values.expiration_num + form.values.expiration_unit;

      const expirationDate = dayjs().add(
        form.values.expiration_num,
        form.values.expiration_unit.replace("-", "") as ManipulateType,
      );

      let expirationExceeded = false;
      let maxHumanized = "";

      if (expirationLimit.value !== 0) {
        const maxDate = dayjs().add(
          expirationLimit.value,
          expirationLimit.unit as ManipulateType,
        );
        if (form.values.never_expires || expirationDate.isAfter(maxDate)) {
          expirationExceeded = true;
          maxHumanized = dayjs
            .duration(
              expirationLimit.value,
              expirationLimit.unit as ManipulateType,
            )
            .humanize();
        }
      }

      if (expirationExceeded) {
        form.setFieldError(
          "expiration_num",
          t("upload.modal.expires.error.too-long", { max: maxHumanized }),
        );
        return;
      }

      const token = await resolveCaptchaToken();
      if (showCaptcha && !token) return;

      uploadCallback(
        {
          id: values.link,
          name: values.name,
          expiration: expirationString,
          recipients: normalizeRecipientEmails(values.recipients),
          description: values.description,
          security: {
            password: values.password || undefined,
            maxViews: values.maxViews || undefined,
          },
          shareE2EKeyViaEmail: values.shareE2EKeyViaEmail,
          ...(token && { captchaToken: token }),
          ...(values.senderName && { senderName: values.senderName }),
          ...(values.senderEmail && { senderEmail: values.senderEmail }),
          notifyOnDownload: values.notifyOnDownload,
          ...(values.teamFolderId && { teamFolderId: values.teamFolderId }),
          ...(options.teamFileRequestId && {
            teamFileRequestId: options.teamFileRequestId,
          }),
        },
        files,
      );
      modals.closeAll();
    }
  });

  return (
    <>
      {showNotSignedInAlert && !options.isUserSignedIn && (
        <Alert
          withCloseButton
          onClose={() => setShowNotSignedInAlert(false)}
          icon={<TbAlertCircle size={16} />}
          title={t("upload.modal.not-signed-in")}
          color="yellow"
        >
          <FormattedMessage id="upload.modal.not-signed-in-description" />
        </Alert>
      )}
      <form onSubmit={onSubmit}>
        <Stack align="stretch">
          {!options.isUserSignedIn && !options.isReverseShare && (
            <Group grow>
              <TextInput
                variant="filled"
                label={t("upload.modal.sender.name.label")}
                placeholder={t("upload.modal.sender.name.placeholder")}
                {...form.getInputProps("senderName")}
              />
              <TextInput
                variant="filled"
                label={t("upload.modal.sender.email.label")}
                placeholder={t("upload.modal.sender.email.placeholder")}
                inputMode="email"
                {...form.getInputProps("senderEmail")}
              />
            </Group>
          )}
          {!options.isReverseShare && !options.fixedLifetime && (
            <>
              <Grid align={form.errors.expiration_num ? "center" : "flex-end"}>
                <Grid.Col span={{ base: 12, xs: 6 }}>
                  <NumberInput
                    min={1}
                    max={99999}
                    decimalScale={0}
                    variant="filled"
                    label={t("upload.modal.expires.label")}
                    disabled={form.values.never_expires}
                    {...form.getInputProps("expiration_num")}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, xs: 6 }}>
                  <Select
                    disabled={form.values.never_expires}
                    {...form.getInputProps("expiration_unit")}
                    data={[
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
                      ...(options.isAdmin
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
              {expirationLimit.value === 0 && (
                <Checkbox
                  label={t("upload.modal.expires.never-long")}
                  {...form.getInputProps("never_expires")}
                />
              )}
              <Text
                fs="italic"
                size="xs"
                style={{
                  color: "var(--mantine-color-gray-6)",
                }}
              >
                {getExpirationPreview(
                  {
                    neverExpires: t("upload.modal.completed.never-expires"),
                    expiresOn: t("upload.modal.completed.expires-on"),
                  },
                  form,
                )}
              </Text>
            </>
          )}
          <Accordion>
            <Accordion.Item value="link" style={{ borderBottom: "none" }}>
              <Accordion.Control>
                <FormattedMessage id="upload.modal.accordion.link.title" />
              </Accordion.Control>
              <Accordion.Panel>
                <Stack align="stretch">
                  <Group align={form.errors.link ? "center" : "flex-end"}>
                    <TextInput
                      style={{ flex: "1" }}
                      variant="filled"
                      label={t("upload.modal.link.label")}
                      placeholder="myAwesomeShare"
                      {...form.getInputProps("link")}
                    />
                    <Button
                      style={{ flex: "0 0 auto" }}
                      variant="outline"
                      onClick={() =>
                        form.setFieldValue(
                          "link",
                          generateShareId(options.shareIdLength),
                        )
                      }
                    >
                      <FormattedMessage id="common.button.random" />
                    </Button>
                  </Group>
                  <Text
                    truncate="end"
                    fs="italic"
                    size="xs"
                    style={{
                      color: "var(--mantine-color-gray-6)",
                    }}
                  >
                    {`${config.getString("general.appUrl")}/s/${form.values.link}`}
                  </Text>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
            <Accordion.Item
              value="description"
              style={{ borderBottom: "none" }}
            >
              <Accordion.Control>
                <FormattedMessage id="upload.modal.accordion.name-and-description.title" />
              </Accordion.Control>
              <Accordion.Panel>
                <Stack align="stretch">
                  <TextInput
                    variant="filled"
                    placeholder={t(
                      "upload.modal.accordion.name-and-description.name.placeholder",
                    )}
                    {...form.getInputProps("name")}
                  />
                  <Textarea
                    variant="filled"
                    placeholder={t(
                      "upload.modal.accordion.name-and-description.description.placeholder",
                    )}
                    {...form.getInputProps("description")}
                  />
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
            {/* [UX/Security] Disabled for reverse share uploads: the uploader
               must not be able to forward encrypted files to unintended
               third-party recipients. Only the reverse share creator
               should receive the completed share link. */}
            {options.enableEmailRecepients && !options.isReverseShare && (
              <Accordion.Item
                value="recipients"
                style={{ borderBottom: "none" }}
              >
                <Accordion.Control>
                  <FormattedMessage id="upload.modal.accordion.email.title" />
                </Accordion.Control>
                <Accordion.Panel>
                  <div ref={recipientWrapperRef}>
                    <MultiSelect
                      data={recipientOptions}
                      placeholder={t(
                        "upload.modal.accordion.email.placeholder",
                      )}
                      searchable
                      id="recipient-emails"
                      inputMode="email"
                      searchValue={emailSearch}
                      onSearchChange={setEmailSearch}
                      {...form.getInputProps("recipients")}
                      onOptionSubmit={(value) => {
                        if (!storedRecipients.includes(value)) {
                          setStoredRecipients((prev) => [...prev, value]);
                        }
                        if (!form.values.recipients.includes(value)) {
                          form.setFieldValue("recipients", [
                            ...form.values.recipients,
                            value,
                          ]);
                        }
                        form.setFieldError("recipients", null);
                        setEmailSearch("");
                      }}
                      onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                        if (e.key === "," || e.key === ";") {
                          e.preventDefault();
                          const inputValue = (
                            e.target as HTMLInputElement
                          ).value.trim();
                          if (inputValue.match(/^\S+@\S+\.\S+$/)) {
                            if (!storedRecipients.includes(inputValue)) {
                              setStoredRecipients((prev) => [
                                ...prev,
                                inputValue,
                              ]);
                            }
                            form.setFieldValue("recipients", [
                              ...form.values.recipients,
                              inputValue,
                            ]);
                            form.setFieldError("recipients", null);
                            setEmailSearch("");
                          }
                        } else if (e.key === " ") {
                          e.preventDefault();
                        }
                      }}
                    />
                  </div>
                </Accordion.Panel>
              </Accordion.Item>
            )}

            {/* Team folder selector: only shown when user is signed in, not a reverse share, has team folders, and no preselected folder */}
            {options.isUserSignedIn &&
              !options.isReverseShare &&
              !options.preselectedTeamFolderId &&
              teamFolderOptions.length > 0 && (
                <Accordion.Item
                  value="team-folder"
                  style={{ borderBottom: "none" }}
                >
                  <Accordion.Control>
                    <FormattedMessage id="upload.modal.team-folder.title" />
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Stack align="stretch">
                      <Select
                        variant="filled"
                        label={t("upload.modal.team-folder.label")}
                        placeholder={t("upload.modal.team-folder.placeholder")}
                        data={teamFolderOptions}
                        clearable
                        searchable
                        {...form.getInputProps("teamFolderId")}
                      />
                      <Text size="xs" c="dimmed">
                        <FormattedMessage id="upload.modal.team-folder.description" />
                      </Text>
                    </Stack>
                  </Accordion.Panel>
                </Accordion.Item>
              )}

            {/* Info: user has teams but no writable folders yet */}
            {options.isUserSignedIn &&
              !options.isReverseShare &&
              teamFolderOptions.length === 0 &&
              myTeams &&
              myTeams.length > 0 && (
                <Accordion.Item
                  value="team-folder-info"
                  style={{ borderBottom: "none" }}
                >
                  <Accordion.Control>
                    <FormattedMessage id="upload.modal.team-folder.title" />
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Alert
                      icon={<TbAlertCircle size={16} />}
                      color="blue"
                      variant="light"
                    >
                      Vous faites partie d'une équipe mais aucun dossier n'y est
                      encore créé. Pour envoyer des fichiers dans votre équipe,
                      rendez-vous d'abord sur la page de l'équipe et créez un
                      dossier dans l'onglet « Dossiers ».
                    </Alert>
                  </Accordion.Panel>
                </Accordion.Item>
              )}

            <Accordion.Item value="security" style={{ borderBottom: "none" }}>
              <Accordion.Control>
                <FormattedMessage id="upload.modal.accordion.security.title" />
              </Accordion.Control>
              <Accordion.Panel>
                <Stack align="stretch">
                  <PasswordInput
                    variant="filled"
                    placeholder={t(
                      "upload.modal.accordion.security.password.placeholder",
                    )}
                    label={t("upload.modal.accordion.security.password.label")}
                    autoComplete="new-password"
                    {...form.getInputProps("password")}
                  />
                  {/* [UX/Security] Max views hidden for reverse share uploads:
                     the uploader could exhaust the view quota before the
                     reverse share creator ever accesses the share. */}
                  {!options.isReverseShare && (
                    <NumberInput
                      min={1}
                      variant="filled"
                      placeholder={t(
                        "upload.modal.accordion.security.max-views.placeholder",
                      )}
                      label={t(
                        "upload.modal.accordion.security.max-views.label",
                      )}
                      {...form.getInputProps("maxViews")}
                    />
                  )}
                  {/* [UX/Security] E2E key email checkbox hidden
                     Also hidden when the user has not yet set up E2E encryption
                     in their account: the key doesn't exist yet so sharing it
                     via email would be meaningless. */}
                  {!options.isReverseShare &&
                    options.isUserSignedIn &&
                    options.userHasE2E &&
                    options.enableEmailRecepients &&
                    options.enableE2EKeyEmailSharing && (
                      <Checkbox
                        label={t(
                          "upload.modal.accordion.security.e2e-key-email.label",
                        )}
                        description={t(
                          "upload.modal.accordion.security.e2e-key-email.description",
                        )}
                        styles={{ description: { whiteSpace: "pre-line" } }}
                        {...form.getInputProps("shareE2EKeyViaEmail", {
                          type: "checkbox",
                        })}
                      />
                    )}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
          <Checkbox
            label={t("upload.modal.notify-download.label")}
            description={t("upload.modal.notify-download.description")}
            styles={{ description: { whiteSpace: "pre-line" } }}
            {...form.getInputProps("notifyOnDownload", {
              type: "checkbox",
            })}
          />
          {showCaptcha && (
            <AltchaCaptcha
              widgetRef={captchaRef}
              onVerify={setCaptchaToken}
              onExpire={handleCaptchaExpire}
              onError={handleCaptchaError}
            />
          )}
          <Button
            type="submit"
            data-autofocus
            disabled={showCaptcha && altcha.shouldWaitForToken && !captchaToken}
          >
            <FormattedMessage id="common.button.share" />
          </Button>
        </Stack>
      </form>
    </>
  );
};

const SimplifiedCreateUploadModalModal = ({
  uploadCallback,
  files,
  options,
}: {
  files: FileUpload[];
  uploadCallback: (_createShare: CreateShare, _files: FileUpload[]) => void;
  options: {
    isUserSignedIn: boolean;
    isReverseShare: boolean;
    allowUnauthenticatedShares: boolean;
    enableEmailRecepients: boolean;
    enableE2EKeyEmailSharing: boolean;
    maxExpiration: Timespan;
    isAdmin?: boolean;
    anonymousMaxExpiration: Timespan;
    shareIdLength: number;
    captchaEnabled?: boolean;
  };
}) => {
  const modals = useModals();
  const t = useTranslate();
  const altcha = useAltchaSettings();

  const captchaRef = useRef<AltchaWidgetHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const showCaptcha = !options.isUserSignedIn && !!options.captchaEnabled;

  const handleCaptchaExpire = () => setCaptchaToken(null);
  const handleCaptchaError = () => {
    setCaptchaToken(null);
    captchaRef.current?.reset();
  };

  const resolveCaptchaToken = async () => {
    if (!showCaptcha) return undefined;
    if (captchaToken) return captchaToken;

    const result = await captchaRef.current?.verify();
    if (result?.payload) {
      setCaptchaToken(result.payload);
      return result.payload;
    }

    return undefined;
  };

  const [showNotSignedInAlert, setShowNotSignedInAlert] = useState(true);

  // Found while the form is filled in, so Share does not wait for it. The
  // server still refuses an id taken in the meantime.
  const preparedLink = useRef<Promise<string | undefined> | null>(null);
  useEffect(() => {
    preparedLink.current = generateAvailableLink(options.shareIdLength).catch(
      () => undefined,
    );
  }, [options.shareIdLength]);

  const validationSchema = yup.object().shape({
    name: yup
      .string()
      .transform((value) => value || undefined)
      .min(3, t("common.error.too-short", { length: 3 }))
      .max(30, t("common.error.too-long", { length: 30 })),
  });

  const form = useForm({
    initialValues: {
      name: undefined,
      description: undefined,
    },
    validate: yupResolver(validationSchema),
  });

  const onSubmit = form.onSubmit(async (values) => {
    const link =
      (await preparedLink.current) ??
      (await generateAvailableLink(options.shareIdLength).catch(() => {
        toast.error(t("upload.modal.link.error.taken"));
        return undefined;
      }));

    if (!link) {
      return;
    }

    const expirationLimit =
      !options.isUserSignedIn && options.anonymousMaxExpiration.value !== 0
        ? options.anonymousMaxExpiration
        : options.maxExpiration;
    const expiration =
      expirationLimit.value === 0
        ? "never"
        : `${expirationLimit.value}-${expirationLimit.unit}`;

    const token = await resolveCaptchaToken();
    if (showCaptcha && !token) return;

    uploadCallback(
      {
        id: link,
        name: values.name,
        expiration,
        recipients: [],
        description: values.description,
        security: {
          password: undefined,
          maxViews: undefined,
        },
        ...(token && { captchaToken: token }),
      },
      files,
    );
    modals.closeAll();
  });

  return (
    <Stack>
      {showNotSignedInAlert && !options.isUserSignedIn && (
        <Alert
          withCloseButton
          onClose={() => setShowNotSignedInAlert(false)}
          icon={<TbAlertCircle size={16} />}
          title={t("upload.modal.not-signed-in")}
          color="yellow"
        >
          <FormattedMessage id="upload.modal.not-signed-in-description" />
        </Alert>
      )}
      <form onSubmit={onSubmit}>
        <Stack align="stretch">
          <Stack align="stretch">
            <TextInput
              variant="filled"
              placeholder={t(
                "upload.modal.accordion.name-and-description.name.placeholder",
              )}
              {...form.getInputProps("name")}
            />
            <Textarea
              variant="filled"
              placeholder={t(
                "upload.modal.accordion.name-and-description.description.placeholder",
              )}
              {...form.getInputProps("description")}
            />
          </Stack>
          {showCaptcha && (
            <AltchaCaptcha
              widgetRef={captchaRef}
              onVerify={setCaptchaToken}
              onExpire={handleCaptchaExpire}
              onError={handleCaptchaError}
            />
          )}
          <Button
            type="submit"
            data-autofocus
            disabled={showCaptcha && altcha.shouldWaitForToken && !captchaToken}
          >
            <FormattedMessage id="common.button.share" />
          </Button>
        </Stack>
      </form>
    </Stack>
  );
};

export default showCreateUploadModal;
