import { useRouter } from "next/router";
import { useEffect } from "react";
import {
  isDownloadActive,
  isUploadActive,
} from "../services/upload-state.service";
import {
  checkSafeLinePageSession,
  claimSafeLineReload,
  isSafeLineSessionExpired,
} from "../utils/safelineChallenge.util";

const canReload = () =>
  !isUploadActive() && !isDownloadActive() && claimSafeLineReload();

const loadDocument = (url: string) => {
  const { pathname, search, hash } = window.location;
  if (url === `${pathname}${search}${hash}`) window.location.reload();
  else window.location.assign(url);
};

/**
 * Once the firewall session has expired, the next page change loads the
 * document again so its challenge runs at top level, before any upload.
 */
export default function useSafeLineReload() {
  const router = useRouter();

  useEffect(() => {
    let aborted: Error | null = null;
    const onStart = (url: string, { shallow }: { shallow: boolean }) => {
      if (shallow || !isSafeLineSessionExpired() || !canReload()) return;
      loadDocument(url);
      aborted = new Error("Route change aborted.");
      throw aborted;
    };
    // The aborted client navigation is replaced by the document load.
    const onRejection = (event: PromiseRejectionEvent) => {
      if (aborted && event.reason === aborted) event.preventDefault();
    };
    const onComplete = async (
      _url: string,
      { shallow }: { shallow: boolean },
    ) => {
      if (shallow || !(await checkSafeLinePageSession()) || !canReload())
        return;
      window.location.reload();
    };

    router.events.on("routeChangeStart", onStart);
    router.events.on("routeChangeComplete", onComplete);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      router.events.off("routeChangeStart", onStart);
      router.events.off("routeChangeComplete", onComplete);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [router]);
}
