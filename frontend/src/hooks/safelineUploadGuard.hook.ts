import { useEffect, useRef, useState } from "react";
import {
  createUploadSessionGuard,
  type UploadSessionState,
} from "../utils/safelineUploadGuard.util";

const CHECK_INTERVAL_MS = 2 * 60_000;

export default function useSafeLineUploadGuard({
  hasFiles,
  busy,
}: {
  hasFiles: boolean;
  busy: boolean;
}) {
  const [state, setState] = useState<UploadSessionState>("ok");
  const page = useRef({ hasFiles, busy });
  const [guard] = useState(() =>
    createUploadSessionGuard({
      hasFiles: () => page.current.hasFiles,
      isBusy: () => page.current.busy,
      onState: setState,
    }),
  );

  useEffect(() => {
    page.current = { hasFiles, busy };
  }, [hasFiles, busy]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void guard.check();
    };
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [guard]);

  useEffect(() => {
    if (hasFiles) void guard.check();
  }, [hasFiles, guard]);

  return { state, blocked: state !== "ok", guard };
}
