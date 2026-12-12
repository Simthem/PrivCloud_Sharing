import {
  checkSafeLinePageSession,
  claimSafeLineReload,
  resolveChallengeViaIframe,
  resolveChallengeViaPopup,
} from "./safelineChallenge.util";

/** ok: uploads may start. verifying: a check runs. confirm: one click is needed. failed: that click did not succeed. */
export type UploadSessionState = "ok" | "verifying" | "confirm" | "failed";

type UploadSessionGuardOptions = {
  hasFiles: () => boolean;
  isBusy: () => boolean;
  onState: (_state: UploadSessionState) => void;
  isEditing?: () => boolean;
  isSessionExpired?: () => Promise<boolean>;
  solveSilently?: () => Promise<boolean>;
  solveWithWindow?: () => Promise<void>;
  claimReload?: () => boolean;
  reload?: () => void;
};

const isEditingText = () => {
  const element = document.activeElement;
  return (
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement) &&
    element.value !== ""
  );
};

/**
 * Keeps the upload page usable once the firewall session has expired. With
 * nothing to lose the page reloads. With files selected the selection stays
 * and the session is renewed in the background, or with one click.
 */
export function createUploadSessionGuard({
  hasFiles,
  isBusy,
  onState,
  isEditing = isEditingText,
  isSessionExpired = checkSafeLinePageSession,
  solveSilently = () => resolveChallengeViaIframe(),
  solveWithWindow = () => resolveChallengeViaPopup(),
  claimReload = claimSafeLineReload,
  reload = () => window.location.reload(),
}: UploadSessionGuardOptions) {
  let state: UploadSessionState = "ok";
  let waiting: Array<(_renewed: boolean) => void> = [];

  const setState = (next: UploadSessionState) => {
    state = next;
    onState(next);
  };

  const renewed = () => {
    setState("ok");
    const resume = waiting;
    waiting = [];
    for (const resolve of resume) resolve(true);
  };

  const renew = async () => {
    setState("verifying");
    if (await solveSilently()) renewed();
    else setState("confirm");
  };

  return {
    /** Runs when the page becomes visible, regains focus or gets files. */
    async check(): Promise<void> {
      if (state !== "ok" || isBusy()) return;
      if (!(await isSessionExpired())) return;
      if (state !== "ok" || isBusy()) return;
      if (!hasFiles()) {
        if (isEditing()) return;
        if (claimReload()) return reload();
      }
      await renew();
    },

    /** Resolves once uploads may start, false if the page is abandoned. */
    async ready(): Promise<boolean> {
      if (state === "ok") {
        if (!(await isSessionExpired())) return true;
        if (state === "ok") void renew();
      }
      return new Promise((resolve) => waiting.push(resolve));
    },

    /** Call from the click itself: the browser only opens the window during it. */
    confirm(): Promise<void> {
      if (state !== "confirm" && state !== "failed") return Promise.resolve();
      const solving = solveWithWindow();
      setState("verifying");
      return solving.then(renewed, () => setState("failed"));
    },

    abandon(): void {
      const resume = waiting;
      waiting = [];
      for (const resolve of resume) resolve(false);
      reload();
    },

    state: () => state,
  };
}
