import { Alert, Button, Group, Loader, Text } from "@mantine/core";
import { useEffect, useRef } from "react";
import { TbShieldLock } from "react-icons/tb";
import useTranslate from "../../hooks/useTranslate.hook";
import type { UploadSessionState } from "../../utils/safelineUploadGuard.util";
import { isSafeLinePopupBlocked } from "../../utils/safelineChallenge.util";

const UploadSessionNotice = ({
  state,
  onConfirm,
  onReload,
}: {
  state: UploadSessionState;
  onConfirm: () => void;
  onReload: () => void;
}) => {
  const t = useTranslate();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state === "confirm" || state === "failed") confirmRef.current?.focus();
  }, [state]);

  if (state === "ok") return null;

  if (state === "verifying") {
    return (
      <Alert
        my="md"
        color="blue"
        icon={<Loader size={18} />}
        title={t("upload.session.verifying.title")}
      >
        <Text size="sm">{t("upload.session.kept")}</Text>
      </Alert>
    );
  }

  const failed = state === "failed";
  return (
    <Alert
      my="md"
      color={failed ? "red" : "orange"}
      icon={<TbShieldLock size={18} />}
      title={t(
        failed ? "upload.session.failed.title" : "upload.session.expired.title",
      )}
    >
      <Text size="sm">
        {failed && isSafeLinePopupBlocked()
          ? t("upload.session.failed.popup-blocked", {
              host: window.location.host,
            })
          : t(
              failed
                ? "upload.session.failed.message"
                : "upload.session.expired.message",
            )}
      </Text>
      <Group mt="sm" gap="sm">
        <Button ref={confirmRef} onClick={onConfirm}>
          {t(
            failed
              ? "upload.session.failed.retry"
              : "upload.session.expired.confirm",
          )}
        </Button>
        <Button variant="subtle" color="gray" onClick={onReload}>
          {t("upload.session.reload")}
        </Button>
      </Group>
    </Alert>
  );
};

export default UploadSessionNotice;
