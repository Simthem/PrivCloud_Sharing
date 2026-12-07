import { useCallback, useRef, useState } from "react";
import shareService from "../services/share.service";
import { downloadErrorKey } from "../utils/downloadError.util";
import toast from "../utils/toast.util";
import useTranslate from "./useTranslate.hook";

type ZipFile = Parameters<typeof shareService.downloadFilesAsZip>[0][number];

/** One zip download at a time, with its progress in percent. */
export default function useZipDownload(encodedKey: string | null) {
  const t = useTranslate();
  const [progress, setProgress] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);

  const start = useCallback(
    async (files: ZipFile[], zipName: string) => {
      if (controller.current || files.length === 0) return;
      const current = new AbortController();
      controller.current = current;
      setProgress(0);
      try {
        await shareService.downloadFilesAsZip(
          files,
          encodedKey,
          zipName,
          (downloaded, total) =>
            setProgress(
              total > 0 ? Math.min(100, (downloaded / total) * 100) : 0,
            ),
          current.signal,
        );
      } catch (error) {
        const message = downloadErrorKey(error);
        if (message) toast.error(t(message));
      } finally {
        controller.current = null;
        setProgress(null);
      }
    },
    [encodedKey, t],
  );

  const cancel = useCallback(() => controller.current?.abort(), []);

  return { progress, start, cancel };
}
