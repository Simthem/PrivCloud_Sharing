import {
  ActionIcon,
  Box,
  Button,
  Card,
  Center,
  Checkbox,
  Code,
  Collapse,
  Grid,
  Group,
  NumberInput,
  Select,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useMediaQuery } from "@mantine/hooks";
import { useModals } from "@mantine/modals";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "../../utils/dayjs";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import {
  TbCheck,
  TbCopy,
  TbEye,
  TbEyeOff,
  TbInfoCircle,
  TbKey,
  TbLock,
  TbPencil,
  TbPlus,
  TbQrcode,
  TbSignature,
  TbTrash,
  TbWorldCheck,
  TbWorldOff,
  TbChevronDown,
} from "react-icons/tb";
import { FormattedMessage } from "react-intl";
import Meta from "../../components/Meta";
import showReverseShareLinkModal from "../../components/account/showReverseShareLinkModal";
import showShareLinkModal from "../../components/account/showShareLinkModal";
import showQrCodeModal from "../../components/core/showQrCodeModal";
import CenterLoader from "../../components/core/CenterLoader";
import RequestSignatureModal from "../../components/signing/RequestSignatureModal";
import showCreateReverseShareModal from "../../components/share/modals/showCreateReverseShareModal";
import useConfig from "../../hooks/config.hook";
import useTranslate from "../../hooks/useTranslate.hook";
import shareService from "../../services/share.service";
import { MyReverseShare, MyShare } from "../../types/share.type";
import { FileMetaData } from "../../types/File.type";
import { defaultShareTitle } from "../../utils/shareTitle.util";
import { byteToHumanSizeString } from "../../utils/fileSize.util";
import { copyToClipboard } from "../../utils/clipboard.util";
import toast from "../../utils/toast.util";
import { getExpirationPreview } from "../../utils/date.util";
import { Timespan } from "../../types/timespan.type";
import {
  getUserKey,
  importKeyFromBase64,
  exportKeyToBase64,
  unwrapReverseShareKey,
} from "../../utils/crypto.util";
import {
  decryptShareFileNames,
  isFileMetaShare,
  openReverseShareName,
  openShareInfo,
  signatureFileOf,
} from "../../utils/fileMetadata.util";
import useUser from "../../hooks/user.hook";
import ShareDurationField, {
  ShareDurationLimit,
  shareDurationDefaults,
  shareDurationError,
  shareDurationValue,
} from "../../components/share/ShareDurationField";

// The link row and the shares it received share one background.
const RECEIVED_BACKGROUND = "var(--mantine-color-default-hover)";

// -- K_rs display component (similar to master key in E2E settings) --
const RsKeyDisplay = ({ rsKey }: { rsKey: string }) => {
  const t = useTranslate();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const masked = rsKey.slice(0, 8) + "••••••••••••" + rsKey.slice(-8);

  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">
        {t("account.reverseShares.rsKey.description")}
      </Text>
      <Group gap="xs" wrap="nowrap">
        <Code
          block
          style={{
            flex: 1,
            wordBreak: "break-all",
            fontSize: "0.75rem",
            userSelect: revealed ? "all" : "none",
          }}
        >
          {revealed ? rsKey : masked}
        </Code>
        <Tooltip
          label={
            revealed
              ? t("account.reverseShares.rsKey.hide")
              : t("account.reverseShares.rsKey.reveal")
          }
        >
          <ActionIcon
            variant="light"
            size="sm"
            onClick={() => setRevealed((v) => !v)}
          >
            {revealed ? <TbEyeOff size={14} /> : <TbEye size={14} />}
          </ActionIcon>
        </Tooltip>
        <Tooltip
          label={
            copied
              ? t("account.reverseShares.rsKey.copied")
              : t("account.reverseShares.rsKey.copy")
          }
        >
          <ActionIcon
            variant="light"
            size="sm"
            onClick={async () => {
              const ok = await copyToClipboard(rsKey);
              if (ok) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
          >
            {copied ? <TbCheck size={14} color="teal" /> : <TbCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      </Group>
    </Stack>
  );
};

// -- Edit expiration modal body --
const EditExpirationBody = ({
  reverseShareId,
  maxExpiration: _maxExpiration,
  permanent,
  maxShareDuration,
  durationLimit,
  onSaved,
}: {
  reverseShareId: string;
  maxExpiration: Timespan;
  permanent: boolean;
  maxShareDuration?: string | null;
  durationLimit: ShareDurationLimit;
  onSaved: () => void;
}) => {
  const t = useTranslate();

  const form = useForm({
    initialValues: {
      never_expires: false,
      expiration_num: 1,
      expiration_unit: "-days",
      ...shareDurationDefaults(maxShareDuration),
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    const durationError = shareDurationError(values, durationLimit, t);
    if (durationError) {
      form.setFieldError("maxDurationNum", durationError);
      return;
    }
    const maxDuration = shareDurationValue(values, durationLimit);

    try {
      await shareService.updateReverseShare(
        reverseShareId,
        permanent
          ? { maxShareDuration: maxDuration }
          : {
              ...(["never_expires", "expiration_num", "expiration_unit"].some(
                (field) => form.isDirty(field),
              ) && {
                shareExpiration: values.never_expires
                  ? "never"
                  : values.expiration_num + values.expiration_unit,
              }),
              maxShareDuration: maxDuration,
            },
      );
      toast.success(t("account.reverseShares.notify.expiration-updated"));
      onSaved();
    } catch {
      toast.error(t("account.reverseShares.notify.expiration-update-failed"));
    }
  });

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="sm">
        {!permanent && (
          <>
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
              label={t("upload.modal.expires.never-long")}
              {...form.getInputProps("never_expires", { type: "checkbox" })}
            />
            <Text
              fs="italic"
              size="xs"
              style={{ color: "var(--mantine-color-gray-6)" }}
            >
              {getExpirationPreview(
                {
                  neverExpires: t("account.reverseShare.never-expires"),
                  expiresOn: t("account.reverseShare.expires-on"),
                },
                form,
              )}
            </Text>
          </>
        )}
        <ShareDurationField form={form} limit={durationLimit} />
        <Button type="submit" mt="xs">
          <FormattedMessage id="common.button.save" />
        </Button>
      </Stack>
    </form>
  );
};

const MyShares = () => {
  const modals = useModals();
  const t = useTranslate();
  const queryClient = useQueryClient();
  const isMobile = useMediaQuery("(max-width: 680px)");
  const [expandedRs, setExpandedRs] = useState<string | null>(null);
  // Desktop: the shares received through a link open under its row.
  const [openReceived, setOpenReceived] = useState<Set<string>>(new Set());
  const toggleReceived = (id: string) =>
    setOpenReceived((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const config = useConfig();
  const { user } = useUser();

  const {
    data: reverseShares,
    isLoading,
    isError,
    refetch,
  } = useQuery<MyReverseShare[]>({
    queryKey: ["myReverseShares"],
    queryFn: shareService.getMyReverseShares,
  });

  const deleteReverseShareMutation = useMutation({
    mutationFn: (reverseShare: string) =>
      shareService.removeReverseShare(reverseShare),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["myReverseShares"] });
      toast.success(t("account.shares.notify.deleted-success"));
    },
    onError: () => {
      toast.error(t("account.shares.notify.delete-fail"));
    },
  });

  // Configured upload limit
  const { data: configuredMaxShareSize } = useQuery({
    queryKey: ["uploadLimit"],
    queryFn: async () => ({ maxSize: 0, usedSize: 0 }), // 0 = no configured limit
    refetchInterval: Infinity,
    refetchOnWindowFocus: false,
  });

  const shareLimit = config.getTimespan("share.maxExpiration");
  const unlimited = !!user?.isAdmin || shareLimit.value === 0;
  const durationLimit: ShareDurationLimit = {
    allowNever: unlimited,
    allowYears: !!user?.isAdmin,
    max: unlimited ? null : shareLimit,
  };

  const deleteShareMutation = useMutation({
    mutationFn: (shareId: string) => shareService.remove(shareId, true),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["myReverseShares"] });
      toast.success(t("account.shares.notify.deleted-success"));
    },
    onError: () => {
      toast.error(t("account.shares.notify.delete-fail"));
    },
  });

  // Bulk selection (reverse shares)
  const [selectedRs, setSelectedRs] = useState<Set<string>>(new Set());
  const toggleSelectRs = (id: string) => {
    setSelectedRs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleAllRs = () => {
    if (!reverseShares) return;
    if (selectedRs.size === reverseShares.length) setSelectedRs(new Set());
    else setSelectedRs(new Set(reverseShares.map((rs) => rs.id)));
  };
  const isLinkEnded = (reverseShare: MyReverseShare) => {
    const end = dayjs(reverseShare.shareExpiration);
    return end.unix() !== 0 && end.isBefore(dayjs());
  };
  const confirmDeleteLinks = (links: MyReverseShare[]) => {
    const count = links.length;
    if (count === 0) return;
    const files = links.reduce(
      (sum, link) =>
        sum +
        link.shares.reduce((n, share) => n + (share.files?.length ?? 0), 0),
      0,
    );
    modals.openConfirmModal({
      title:
        count === 1
          ? t("account.reverseShares.modal.delete.title")
          : t("account.reverseShares.bulk-delete.title", { count }),
      children: (
        <Stack gap="xs">
          <Text size="sm">
            <FormattedMessage
              id={
                count === 1
                  ? "account.reverseShares.modal.delete.description"
                  : "account.reverseShares.bulk-delete.description"
              }
              values={{ count }}
            />
          </Text>
          {files > 0 && (
            <Text size="sm" fw={600} c="red">
              <FormattedMessage
                id="account.reverseShares.delete.files-warning"
                values={{ files }}
              />
            </Text>
          )}
        </Stack>
      ),
      labels: {
        confirm:
          files > 0
            ? t("account.reverseShares.delete.confirm-files", { count })
            : t("common.button.delete"),
        cancel: t("common.button.cancel"),
      },
      confirmProps: { color: "red" },
      onConfirm: () => {
        links.forEach((link) => deleteReverseShareMutation.mutate(link.id));
        setSelectedRs((prev) => {
          const next = new Set(prev);
          links.forEach((link) => next.delete(link.id));
          return next;
        });
      },
    });
  };
  const bulkDeleteRs = () =>
    confirmDeleteLinks(
      (reverseShares ?? []).filter((link) => selectedRs.has(link.id)),
    );

  // -- Copier le lien reverse share avec fragment E2E si applicable --
  // Cache des clés K_rs déchiffrées : reverseShareId -> base64url de K_rs
  const [rsKeyCache, setRsKeyCache] = useState<Record<string, string>>({});

  const unwrapRsKey = useCallback(
    async (reverseShare: MyReverseShare): Promise<string | null> => {
      if (!reverseShare.encryptedReverseShareKey) return null;

      // Retourner depuis le cache si disponible
      if (rsKeyCache[reverseShare.id]) return rsKeyCache[reverseShare.id];

      try {
        const masterKeyEncoded = getUserKey();
        if (!masterKeyEncoded) return null;
        const masterKey = await importKeyFromBase64(masterKeyEncoded);
        const rsKey = await unwrapReverseShareKey(
          reverseShare.encryptedReverseShareKey,
          masterKey,
        );
        const rsKeyEncoded = await exportKeyToBase64(rsKey);
        setRsKeyCache((prev) => ({ ...prev, [reverseShare.id]: rsKeyEncoded }));
        return rsKeyEncoded;
      } catch {
        console.error("Erreur lors du déchiffrement de la clé reverse share");
        return null;
      }
    },
    [rsKeyCache],
  );

  // FILE_META_V1: titles of received shares encrypted with K_rs, opened once
  // the key of their reverse share is known.
  const [receivedTitles, setReceivedTitles] = useState<
    Record<string, string | undefined>
  >({});
  useEffect(() => {
    if (!reverseShares) return;
    const pending = reverseShares.flatMap((rs) =>
      rsKeyCache[rs.id]
        ? rs.shares
            .filter(
              (share) => share.encryptedInfo && !(share.id in receivedTitles),
            )
            .map((share) => ({ share, key: rsKeyCache[rs.id] }))
        : [],
    );
    if (pending.length === 0) return;
    let cancelled = false;
    void Promise.all(
      pending.map(
        async ({ share, key }) =>
          [share.id, (await openShareInfo(share, key)).name] as const,
      ),
    ).then((entries) => {
      if (!cancelled) {
        setReceivedTitles((prev) => ({
          ...prev,
          ...Object.fromEntries(entries),
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reverseShares, rsKeyCache, receivedTitles]);
  // An untitled share is named after its first file, once readable.
  const receivedShareName = (share: MyShare) => {
    const named = (receivedTitles[share.id] || share.name)?.trim();
    if (named) return named;
    const files = isFileMetaShare(share)
      ? receivedFiles[share.id]
      : (share.files as FileMetaData[] | undefined);
    const title = defaultShareTitle(files, !!files);
    if (!title) return t("share.title.untitled");
    return title.others
      ? t("share.title.withOthers", { name: title.name, count: title.others })
      : title.name;
  };

  // FILE_META_V1: names of the received files, opened with the same K_rs
  // before the PDF filter of the signature button.
  const [receivedFiles, setReceivedFiles] = useState<
    Record<string, FileMetaData[]>
  >({});
  useEffect(() => {
    if (!reverseShares) return;
    const pending = reverseShares.flatMap((rs) =>
      rsKeyCache[rs.id]
        ? rs.shares
            .filter(
              (share) => isFileMetaShare(share) && !(share.id in receivedFiles),
            )
            .map((share) => ({ share, key: rsKeyCache[rs.id] }))
        : [],
    );
    if (pending.length === 0) return;
    let cancelled = false;
    void Promise.all(
      pending.map(
        async ({ share, key }) =>
          [
            share.id,
            await decryptShareFileNames<FileMetaData>(
              share.id,
              (share.files ?? []) as FileMetaData[],
              key,
            ),
          ] as const,
      ),
    ).then((entries) => {
      if (!cancelled) {
        setReceivedFiles((prev) => ({
          ...prev,
          ...Object.fromEntries(entries),
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reverseShares, rsKeyCache, receivedFiles]);

  const [sigModalShare, setSigModalShare] = useState<{
    id: string;
    files: { id: string; name: string; encryptedName: boolean }[];
    key: string | null;
  } | null>(null);
  const signablePdfFiles = (share: MyShare) =>
    (
      ((isFileMetaShare(share) ? receivedFiles[share.id] : share.files) ??
        []) as FileMetaData[]
    )
      .filter((f) => !f.metadataUnreadable && /\.pdf$/i.test(f.name || ""))
      .map(signatureFileOf);
  const canRequestSignature = (share: MyShare, rs: MyReverseShare) =>
    (!share.isE2EEncrypted || !!rsKeyCache[rs.id]) &&
    signablePdfFiles(share).length > 0;
  const openSignatureRequest = (share: MyShare, rs: MyReverseShare) =>
    setSigModalShare({
      id: share.id,
      files: signablePdfFiles(share),
      key: share.isE2EEncrypted ? rsKeyCache[rs.id] : null,
    });

  // Names of the links themselves, encrypted with their K_rs.
  const [linkNames, setLinkNames] = useState<
    Record<string, string | undefined>
  >({});
  useEffect(() => {
    if (!reverseShares) return;
    const pending = reverseShares.filter(
      (rs) => rs.encryptedName && rsKeyCache[rs.id] && !(rs.id in linkNames),
    );
    if (pending.length === 0) return;
    let cancelled = false;
    void Promise.all(
      pending.map(
        async (rs) =>
          [rs.id, await openReverseShareName(rs, rsKeyCache[rs.id])] as const,
      ),
    ).then((entries) => {
      if (!cancelled) {
        setLinkNames((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reverseShares, rsKeyCache, linkNames]);
  const linkName = (rs: MyReverseShare) => linkNames[rs.id] || rs.name;

  // Pré-déchiffrer les clés au chargement
  useEffect(() => {
    if (!reverseShares) return;
    reverseShares.forEach((rs) => {
      if (rs.encryptedReverseShareKey && !rsKeyCache[rs.id]) {
        unwrapRsKey(rs);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reverseShares]);

  const handleCopyReverseShareLink = async (reverseShare: MyReverseShare) => {
    let link = `${config.getString("general.appUrl")}/upload/${reverseShare.token}`;

    const rsKeyEncoded = await unwrapRsKey(reverseShare);
    if (rsKeyEncoded) {
      link += `#key=${rsKeyEncoded}`;
    }

    const ok = await copyToClipboard(link);
    if (ok) {
      toast.success(t("common.notify.copied-link"));
    } else {
      showReverseShareLinkModal(modals, link);
    }
  };

  // Copier le lien d'un share reçu via reverse share (avec K_rs)
  const handleCopyShareLink = async (
    shareId: string,
    reverseShare: MyReverseShare,
  ) => {
    let link = `${config.getString("general.appUrl")}/s/${shareId}`;

    const rsKeyEncoded = await unwrapRsKey(reverseShare);
    if (rsKeyEncoded) {
      link += `#key=${rsKeyEncoded}`;
    }

    const ok = await copyToClipboard(link);
    if (ok) {
      toast.success(t("common.notify.copied-link"));
    } else {
      showShareLinkModal(modals, shareId);
    }
  };

  // -- Show K_rs in a modal --
  const handleShowRsKey = async (reverseShare: MyReverseShare) => {
    const rsKeyEncoded = await unwrapRsKey(reverseShare);
    if (!rsKeyEncoded) {
      toast.error(t("account.reverseShares.notify.decrypt-key-failed"));
      return;
    }
    modals.openModal({
      title: t("account.reverseShares.rsKey.title"),
      children: <RsKeyDisplay rsKey={rsKeyEncoded} />,
    });
  };

  // -- Edit expiration modal --
  const handleEditExpiration = (reverseShare: MyReverseShare) => {
    modals.openModal({
      title: t("account.reverseShares.table.expires"),
      children: (
        <EditExpirationBody
          reverseShareId={reverseShare.id}
          maxExpiration={config.getTimespan("share.maxExpiration")}
          permanent={dayjs(reverseShare.shareExpiration).unix() === 0}
          maxShareDuration={reverseShare.maxShareDuration}
          durationLimit={durationLimit}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["myReverseShares"] });
            modals.closeAll();
          }}
        />
      ),
    });
  };

  if (isError) {
    return (
      <Center style={{ height: "70vh" }}>
        <Stack align="center">
          <Title order={3} size={100}>
            {t("error.description")}
          </Title>
          <Text mt="xl" size="lg">
            {t("error.msg.default")}
          </Text>
          <Button onClick={() => refetch()} variant="light">
            <FormattedMessage id="common.button.retry" />
          </Button>
        </Stack>
      </Center>
    );
  }

  if (isLoading || !reverseShares) return <CenterLoader />;

  return (
    <>
      <Meta title={t("account.reverseShares.title")} />
      <Group justify="space-between" align="baseline" mb={20}>
        <Group align="center" gap={3} mb={30}>
          <Title order={3}>
            <FormattedMessage id="account.reverseShares.title" />
          </Title>
          <Tooltip
            position="bottom"
            multiline
            w={220}
            label={t("account.reverseShares.description")}
            events={{ hover: true, focus: false, touch: true }}
          >
            <ActionIcon color="blue" variant="subtle">
              <TbInfoCircle />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Button
          onClick={() =>
            showCreateReverseShareModal(
              modals,
              config.getBoolean("smtp.enabled"),
              config.getTimespan("share.maxExpiration"),
              refetch,
              configuredMaxShareSize?.maxSize,
              !!user?.fileMetaV1ReverseShareWrite,
              durationLimit,
            )
          }
          leftSection={<TbPlus size={20} />}
        >
          <FormattedMessage id="common.button.create" />
        </Button>
      </Group>
      {reverseShares.length == 0 ? (
        <Center style={{ height: "70vh" }}>
          <Stack align="center" gap={10}>
            <Title order={3}>
              <FormattedMessage id="account.reverseShares.title.empty" />
            </Title>
            <Text>
              <FormattedMessage id="account.reverseShares.description.empty" />
            </Text>
          </Stack>
        </Center>
      ) : isMobile ? (
        /* --- Mobile: card layout with expandable sub-shares --- */
        <Stack gap="sm">
          {reverseShares.length > 0 && (
            <Group justify="space-between">
              <Checkbox
                label={t("account.reverseShares.select-all")}
                checked={selectedRs.size === reverseShares.length}
                indeterminate={
                  selectedRs.size > 0 && selectedRs.size < reverseShares.length
                }
                onChange={toggleAllRs}
              />
              {selectedRs.size > 0 && (
                <Button
                  size="compact-sm"
                  color="red"
                  variant="light"
                  leftSection={<TbTrash size={16} />}
                  onClick={bulkDeleteRs}
                >
                  <FormattedMessage
                    id="account.reverseShares.bulk-delete.button"
                    values={{ count: selectedRs.size }}
                  />
                </Button>
              )}
            </Group>
          )}
          {reverseShares.map((reverseShare) => {
            const isOpen = expandedRs === reverseShare.id;
            const hasShares = reverseShare.shares.length > 0;
            return (
              <Card key={reverseShare.id} withBorder padding="sm" radius="md">
                {/* -- RS header card -- */}
                <Group justify="space-between" wrap="nowrap" mb={4}>
                  <Group
                    gap="xs"
                    wrap="nowrap"
                    style={{ minWidth: 0, flex: 1 }}
                  >
                    <Checkbox
                      size="xs"
                      checked={selectedRs.has(reverseShare.id)}
                      onChange={() => toggleSelectRs(reverseShare.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <Box
                      style={{ minWidth: 0, flex: 1 }}
                      onClick={
                        hasShares
                          ? () => setExpandedRs(isOpen ? null : reverseShare.id)
                          : undefined
                      }
                    >
                      <Group gap={6} wrap="nowrap">
                        <Text size="sm" fw={600} truncate="end">
                          {linkName(reverseShare) || reverseShare.id}
                        </Text>
                        {reverseShare.publicAccess ? (
                          <TbWorldCheck size={16} color="teal" />
                        ) : (
                          <TbWorldOff size={16} color="gray" />
                        )}
                      </Group>
                    </Box>
                  </Group>
                  {hasShares && (
                    <ActionIcon variant="subtle" size={28}>
                      <TbChevronDown
                        size={18}
                        data-disclosure-chevron="down"
                        data-opened={isOpen || undefined}
                      />
                    </ActionIcon>
                  )}
                </Group>

                {/* -- RS metadata -- */}
                <Group gap="xs" mb={8}>
                  <Text size="xs" c="dimmed">
                    {hasShares
                      ? reverseShare.shares.length === 1
                        ? `1 ${t("account.reverseShares.table.count.singular")}`
                        : `${reverseShare.shares.length} ${t("account.reverseShares.table.count.plural")}`
                      : t("account.reverseShares.table.no-shares")}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t("account.reverseShares.table.max-size")}:{" "}
                    {byteToHumanSizeString(parseInt(reverseShare.maxShareSize))}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {dayjs(reverseShare.shareExpiration).unix() === 0
                      ? t("account.shares.table.expiry-never")
                      : `${t(isLinkEnded(reverseShare) ? "account.reverseShares.table.ended" : "account.reverseShares.table.expires")} ${dayjs(reverseShare.shareExpiration).format("L")}`}
                  </Text>
                  {dayjs(reverseShare.shareExpiration).unix() !== 0 && (
                    <Text size="xs" c="dimmed">
                      <FormattedMessage id="account.reverseShares.table.remaining" />
                      : {reverseShare.remainingUses}
                    </Text>
                  )}
                </Group>

                {/* -- RS action buttons -- */}
                <Group gap={6} mb={hasShares ? 0 : undefined}>
                  {reverseShare.encryptedReverseShareKey && (
                    <ActionIcon
                      color="yellow"
                      variant="light"
                      size={28}
                      onClick={() => handleShowRsKey(reverseShare)}
                    >
                      <TbKey />
                    </ActionIcon>
                  )}
                  <ActionIcon
                    color="blue"
                    variant="light"
                    size={28}
                    onClick={() => handleEditExpiration(reverseShare)}
                  >
                    <TbPencil />
                  </ActionIcon>
                  {!isLinkEnded(reverseShare) && (
                    <>
                      <ActionIcon
                        color="teal"
                        variant="light"
                        size={28}
                        onClick={() => handleCopyReverseShareLink(reverseShare)}
                      >
                        <TbCopy />
                      </ActionIcon>
                      <ActionIcon
                        color="grape"
                        variant="light"
                        size={28}
                        onClick={async () => {
                          let link = `${config.getString("general.appUrl")}/upload/${reverseShare.token}`;
                          const rsKeyEncoded = await unwrapRsKey(reverseShare);
                          if (rsKeyEncoded) link += `#key=${rsKeyEncoded}`;
                          showQrCodeModal(modals, link);
                        }}
                      >
                        <TbQrcode />
                      </ActionIcon>
                    </>
                  )}
                  <ActionIcon
                    color="red"
                    variant="light"
                    size={28}
                    onClick={() => {
                      confirmDeleteLinks([reverseShare]);
                    }}
                  >
                    <TbTrash />
                  </ActionIcon>
                </Group>

                {/* -- Expandable sub-shares -- */}
                {hasShares && (
                  <Collapse in={isOpen}>
                    <Stack
                      gap={6}
                      mt="sm"
                      pt="sm"
                      style={{
                        borderTop:
                          "1px solid var(--mantine-color-default-border)",
                      }}
                    >
                      {reverseShare.shares.map((share, order) => {
                        const shareHref = rsKeyCache[reverseShare.id]
                          ? `/share/${share.id}#key=${rsKeyCache[reverseShare.id]}`
                          : `/share/${share.id}`;
                        return (
                          <Card
                            key={share.id}
                            withBorder
                            padding="xs"
                            radius="sm"
                            data-reveal
                            style={
                              {
                                backgroundColor: "var(--mantine-color-body)",
                                "--reveal-order": order,
                              } as React.CSSProperties
                            }
                          >
                            <Group justify="space-between" wrap="nowrap">
                              <Box style={{ minWidth: 0, flex: 1 }}>
                                <Link
                                  href={shareHref}
                                  style={{
                                    textDecoration: "none",
                                    color: "inherit",
                                  }}
                                >
                                  <Text
                                    size="xs"
                                    fw={500}
                                    truncate="end"
                                    style={{ cursor: "pointer" }}
                                  >
                                    {receivedShareName(share)}
                                  </Text>
                                </Link>
                                {share.description && (
                                  <Text size="xs" c="dimmed" truncate="end">
                                    {share.description}
                                  </Text>
                                )}
                              </Box>
                              <Group gap={4} wrap="nowrap">
                                {share.security.passwordProtected && (
                                  <TbLock size={14} color="orange" />
                                )}
                                <ActionIcon
                                  color="teal"
                                  variant="light"
                                  size={24}
                                  component={Link}
                                  href={shareHref}
                                >
                                  <TbEye size={14} />
                                </ActionIcon>
                                {canRequestSignature(share, reverseShare) && (
                                  <ActionIcon
                                    color="violet"
                                    variant="light"
                                    size={24}
                                    aria-label={t("signing.modal.title")}
                                    onClick={() =>
                                      openSignatureRequest(share, reverseShare)
                                    }
                                  >
                                    <TbSignature size={14} />
                                  </ActionIcon>
                                )}
                                <ActionIcon
                                  color="teal"
                                  variant="light"
                                  size={24}
                                  onClick={() =>
                                    handleCopyShareLink(share.id, reverseShare)
                                  }
                                >
                                  <TbCopy size={14} />
                                </ActionIcon>
                                <ActionIcon
                                  color="red"
                                  variant="light"
                                  size={24}
                                  onClick={() => {
                                    modals.openConfirmModal({
                                      title: t(
                                        "account.reverseShares.modal.delete-share.title",
                                      ),
                                      children: (
                                        <Text size="sm">
                                          <FormattedMessage id="account.reverseShares.modal.delete-share.description" />
                                        </Text>
                                      ),
                                      confirmProps: { color: "red" },
                                      labels: {
                                        confirm: t("common.button.delete"),
                                        cancel: t("common.button.cancel"),
                                      },
                                      onConfirm: () =>
                                        deleteShareMutation.mutate(share.id),
                                    });
                                  }}
                                >
                                  <TbTrash size={14} />
                                </ActionIcon>
                              </Group>
                            </Group>
                          </Card>
                        );
                      })}
                    </Stack>
                  </Collapse>
                )}
              </Card>
            );
          })}
        </Stack>
      ) : (
        /* --- Desktop: table layout --- */
        <>
          {selectedRs.size > 0 && (
            <Group mb="sm">
              <Button
                size="compact-sm"
                color="red"
                variant="light"
                leftSection={<TbTrash size={16} />}
                onClick={bulkDeleteRs}
              >
                <FormattedMessage
                  id="account.reverseShares.bulk-delete.button"
                  values={{ count: selectedRs.size }}
                />
              </Button>
            </Group>
          )}
          <Box style={{ display: "block", overflowX: "auto" }}>
            <Table
              highlightOnHover
              withRowBorders
              verticalSpacing="sm"
              style={{ tableLayout: "fixed" }}
              styles={{ th: { overflowWrap: "normal" } }}
            >
              <Table.Thead style={{ textAlign: "left" }}>
                <Table.Tr>
                  <Table.Th style={{ width: "3%" }}>
                    <Checkbox
                      size="xs"
                      checked={
                        selectedRs.size === reverseShares.length &&
                        reverseShares.length > 0
                      }
                      indeterminate={
                        selectedRs.size > 0 &&
                        selectedRs.size < reverseShares.length
                      }
                      onChange={toggleAllRs}
                    />
                  </Table.Th>
                  <Table.Th style={{ width: "19%" }}>
                    <FormattedMessage id="account.reverseShares.table.shares" />
                  </Table.Th>
                  <Table.Th style={{ width: "16%" }}>
                    <FormattedMessage id="account.shares.table.name" />
                  </Table.Th>
                  <Table.Th style={{ width: "9%", textAlign: "center" }}>
                    <FormattedMessage id="account.reverseShares.table.public-access" />
                  </Table.Th>
                  <Table.Th style={{ width: "13%" }}>
                    <FormattedMessage id="account.reverseShares.table.remaining" />
                  </Table.Th>
                  <Table.Th style={{ width: "13%" }}>
                    <FormattedMessage id="account.reverseShares.table.max-size" />
                  </Table.Th>
                  <Table.Th style={{ whiteSpace: "nowrap", width: "12%" }}>
                    <FormattedMessage id="account.reverseShares.table.expires" />
                  </Table.Th>
                  <Table.Th style={{ width: "15%" }}></Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {reverseShares.map((reverseShare) => (
                  <React.Fragment key={reverseShare.id}>
                    <Table.Tr
                      style={
                        openReceived.has(reverseShare.id)
                          ? { backgroundColor: RECEIVED_BACKGROUND }
                          : undefined
                      }
                    >
                      <Table.Td>
                        <Checkbox
                          size="xs"
                          checked={selectedRs.has(reverseShare.id)}
                          onChange={() => toggleSelectRs(reverseShare.id)}
                        />
                      </Table.Td>
                      <Table.Td>
                        {reverseShare.shares.length == 0 ? (
                          <Text c="dimmed" size="sm">
                            <FormattedMessage id="account.reverseShares.table.no-shares" />
                          </Text>
                        ) : (
                          <UnstyledButton
                            onClick={() => toggleReceived(reverseShare.id)}
                            aria-expanded={openReceived.has(reverseShare.id)}
                          >
                            <Group gap={6} wrap="nowrap">
                              <Text size="sm">
                                {reverseShare.shares.length == 1
                                  ? `1 ${t(
                                      "account.reverseShares.table.count.singular",
                                    )}`
                                  : `${reverseShare.shares.length} ${t(
                                      "account.reverseShares.table.count.plural",
                                    )}`}
                              </Text>
                              <TbChevronDown
                                size={14}
                                style={{
                                  transition: "transform 150ms ease",
                                  transform: openReceived.has(reverseShare.id)
                                    ? "rotate(180deg)"
                                    : undefined,
                                }}
                              />
                            </Group>
                          </UnstyledButton>
                        )}
                      </Table.Td>
                      <Table.Td>{linkName(reverseShare)}</Table.Td>
                      <Table.Td style={{ textAlign: "center" }}>
                        {reverseShare.publicAccess ? (
                          <ThemeIcon color="green" variant="light">
                            <TbWorldCheck size="1.2rem" />
                          </ThemeIcon>
                        ) : (
                          <ThemeIcon color="red" variant="light">
                            <TbWorldOff size="1.2rem" />
                          </ThemeIcon>
                        )}
                      </Table.Td>
                      <Table.Td>
                        {dayjs(reverseShare.shareExpiration).unix() === 0
                          ? "∞"
                          : reverseShare.remainingUses}
                      </Table.Td>
                      <Table.Td>
                        {byteToHumanSizeString(
                          parseInt(reverseShare.maxShareSize),
                        )}
                      </Table.Td>
                      <Table.Td>
                        {dayjs(reverseShare.shareExpiration).unix() === 0
                          ? t("account.shares.table.expiry-never")
                          : isLinkEnded(reverseShare)
                            ? `${t("account.reverseShares.table.ended")} ${dayjs(reverseShare.shareExpiration).format("LLL")}`
                            : dayjs(reverseShare.shareExpiration).format("LLL")}
                      </Table.Td>
                      <Table.Td>
                        <Group justify="right" gap={4} wrap="nowrap">
                          {reverseShare.encryptedReverseShareKey && (
                            <Tooltip
                              label={t("account.reverseShares.table.show-key")}
                            >
                              <ActionIcon
                                color="yellow"
                                variant="light"
                                size={25}
                                onClick={() => handleShowRsKey(reverseShare)}
                              >
                                <TbKey />
                              </ActionIcon>
                            </Tooltip>
                          )}
                          <Tooltip
                            label={t("account.reverseShares.table.expires")}
                          >
                            <ActionIcon
                              color="blue"
                              variant="light"
                              size={25}
                              onClick={() => handleEditExpiration(reverseShare)}
                            >
                              <TbPencil />
                            </ActionIcon>
                          </Tooltip>
                          {!isLinkEnded(reverseShare) && (
                            <>
                              <ActionIcon
                                color="teal"
                                variant="light"
                                size={25}
                                onClick={() =>
                                  handleCopyReverseShareLink(reverseShare)
                                }
                              >
                                <TbCopy />
                              </ActionIcon>
                              <ActionIcon
                                color="grape"
                                variant="light"
                                size={25}
                                onClick={async () => {
                                  let link = `${config.getString("general.appUrl")}/upload/${reverseShare.token}`;
                                  const rsKeyEncoded =
                                    await unwrapRsKey(reverseShare);
                                  if (rsKeyEncoded) {
                                    link += `#key=${rsKeyEncoded}`;
                                  }
                                  showQrCodeModal(modals, link);
                                }}
                              >
                                <TbQrcode />
                              </ActionIcon>
                            </>
                          )}
                          <ActionIcon
                            color="red"
                            variant="light"
                            size={25}
                            onClick={() => {
                              confirmDeleteLinks([reverseShare]);
                            }}
                          >
                            <TbTrash />
                          </ActionIcon>
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                    {openReceived.has(reverseShare.id) &&
                      reverseShare.shares.length > 0 && (
                        <Table.Tr
                          style={{ backgroundColor: RECEIVED_BACKGROUND }}
                        >
                          <Table.Td />
                          <Table.Td colSpan={7} pt={0}>
                            <Stack
                              gap={6}
                              pl="sm"
                              style={{
                                borderLeft:
                                  "2px solid var(--mantine-color-default-border)",
                              }}
                            >
                              {reverseShare.shares.map((share) => (
                                <Stack key={share.id} mb={6} gap={2}>
                                  <Group
                                    gap="xs"
                                    justify="space-between"
                                    wrap="nowrap"
                                  >
                                    <Box
                                      style={{
                                        minWidth: 0,
                                        flex: 1,
                                        overflow: "hidden",
                                      }}
                                    >
                                      <Link
                                        href={
                                          rsKeyCache[reverseShare.id]
                                            ? `/share/${share.id}#key=${rsKeyCache[reverseShare.id]}`
                                            : `/share/${share.id}`
                                        }
                                        style={{
                                          textDecoration: "none",
                                          color: "inherit",
                                          minWidth: 0,
                                        }}
                                      >
                                        <Text
                                          truncate
                                          size="sm"
                                          style={{ cursor: "pointer" }}
                                        >
                                          {receivedShareName(share)}
                                        </Text>
                                      </Link>
                                    </Box>
                                    <Group gap={4} wrap="nowrap">
                                      {share.security.passwordProtected && (
                                        <Tooltip
                                          label={t(
                                            "account.reverseShares.table.password-protected",
                                          )}
                                          withArrow
                                        >
                                          <ThemeIcon
                                            color="orange"
                                            variant="light"
                                            size={25}
                                          >
                                            <TbLock size={14} />
                                          </ThemeIcon>
                                        </Tooltip>
                                      )}
                                      <Tooltip
                                        label={t(
                                          "account.reverseShares.table.view-files",
                                        )}
                                      >
                                        <ActionIcon
                                          color="teal"
                                          variant="light"
                                          size={25}
                                          component={Link}
                                          href={
                                            rsKeyCache[reverseShare.id]
                                              ? `/share/${share.id}#key=${rsKeyCache[reverseShare.id]}`
                                              : `/share/${share.id}`
                                          }
                                        >
                                          <TbEye />
                                        </ActionIcon>
                                      </Tooltip>
                                      {canRequestSignature(
                                        share,
                                        reverseShare,
                                      ) && (
                                        <Tooltip
                                          label={t("signing.modal.title")}
                                        >
                                          <ActionIcon
                                            color="violet"
                                            variant="light"
                                            size={25}
                                            aria-label={t(
                                              "signing.modal.title",
                                            )}
                                            onClick={() =>
                                              openSignatureRequest(
                                                share,
                                                reverseShare,
                                              )
                                            }
                                          >
                                            <TbSignature />
                                          </ActionIcon>
                                        </Tooltip>
                                      )}
                                      <ActionIcon
                                        color="teal"
                                        variant="light"
                                        size={25}
                                        onClick={() =>
                                          handleCopyShareLink(
                                            share.id,
                                            reverseShare,
                                          )
                                        }
                                      >
                                        <TbCopy />
                                      </ActionIcon>
                                      <ActionIcon
                                        color="red"
                                        variant="light"
                                        size={25}
                                        onClick={() => {
                                          modals.openConfirmModal({
                                            title: t(
                                              "account.reverseShares.modal.delete-share.title",
                                            ),
                                            children: (
                                              <Text size="sm">
                                                <FormattedMessage id="account.reverseShares.modal.delete-share.description" />
                                              </Text>
                                            ),
                                            confirmProps: { color: "red" },
                                            labels: {
                                              confirm: t(
                                                "common.button.delete",
                                              ),
                                              cancel: t("common.button.cancel"),
                                            },
                                            onConfirm: () =>
                                              deleteShareMutation.mutate(
                                                share.id,
                                              ),
                                          });
                                        }}
                                      >
                                        <TbTrash />
                                      </ActionIcon>
                                    </Group>
                                  </Group>
                                  {share.description && (
                                    <Text
                                      size="xs"
                                      c="dimmed"
                                      maw={200}
                                      truncate
                                    >
                                      {share.description}
                                    </Text>
                                  )}
                                </Stack>
                              ))}
                            </Stack>
                          </Table.Td>
                        </Table.Tr>
                      )}
                  </React.Fragment>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        </>
      )}
      {sigModalShare && (
        <RequestSignatureModal
          opened={!!sigModalShare}
          onClose={() => setSigModalShare(null)}
          shareId={sigModalShare.id}
          files={sigModalShare.files}
          encryptionKey={sigModalShare.key}
        />
      )}
    </>
  );
};

export default MyShares;
