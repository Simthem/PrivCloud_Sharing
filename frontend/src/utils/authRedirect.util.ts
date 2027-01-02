const SIGN_IN_PATH = "/auth/signIn";
const LOCAL_URL_BASE = "https://privcloud.invalid";
const UNSAFE_PATH_CHARACTERS = /[\u0000-\u001f\u007f\\]/;
const POST_AUTH_TARGET_STORAGE_KEY = "privcloud.postAuthTarget";
const POST_AUTH_TARGET_TTL_MS = 15 * 60 * 1000;
const OAUTH_SIGN_IN_STORAGE_KEY = "privcloud.oauthSignIn";
const TEAM_KEY_FRAGMENT =
  /^#teamKey=[A-Za-z0-9_-]{16,4096}(?:&version=[1-9][0-9]{0,9})?$/;
const SIGNING_KEY_FRAGMENT = /^#key=[A-Za-z0-9_-]{16,4096}$/;
export const AUTH_SESSION_EXPIRED_EVENT = "privcloud:auth-session-expired";

/**
 * Accept only same-origin application paths as post-authentication targets.
 *
 * The value can come from the query string, so it must not be possible to turn
 * it into an absolute or protocol-relative URL. Returning "/" on invalid input
 * gives callers a deterministic, safe fallback.
 */
export function safeRedirectPath(path?: string | null): string {
  if (
    !path ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    UNSAFE_PATH_CHARACTERS.test(path)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(path, LOCAL_URL_BASE);
    if (parsed.origin !== LOCAL_URL_BASE) return "/";
    // Dot segments can leave a double slash behind, which is another host.
    if (parsed.pathname.startsWith("//")) return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function buildSignInRedirectPath(path?: string | null): string {
  // URL fragments can contain E2E keys. They must never be copied into a
  // query parameter, because query strings are sent to the server and logs.
  const pathWithoutFragment = safeRedirectPath(path).split("#", 1)[0];
  return `${SIGN_IN_PATH}?redirect=${encodeURIComponent(pathWithoutFragment)}`;
}

/** Same rule as buildSignInRedirectPath, for the sign-up page. */
export function buildSignUpRedirectPath(path?: string | null): string {
  const pathWithoutFragment = safeRedirectPath(path).split("#", 1)[0];
  return `/auth/signUp?redirect=${encodeURIComponent(pathWithoutFragment)}`;
}

export function buildExpiredSessionSignInPath(path?: string | null): string {
  return `${buildSignInRedirectPath(path)}&error=session-expired`;
}

export function shouldRequireClassicUploadAuthentication(
  isClassicUploadRoute: boolean,
  allowUnauthenticatedShares: boolean,
  sessionWasExpected: boolean,
): boolean {
  return (
    isClassicUploadRoute && (!allowUnauthenticatedShares || sessionWasExpected)
  );
}

// Routes that only render meaningfully for a signed-in user.
const SESSION_SCOPED_ROUTE_PREFIXES = [
  "/account",
  "/admin",
  "/team",
  "/external",
];

/**
 * Whether a route must resolve the session before it is painted.
 *
 * The auth cookies are SameSite=Strict, so the browser withholds them on
 * cross-site top-level navigations -- for example, a link
 * opened from a mail client.  SSR therefore sees an anonymous request even
 * though the session is intact, and painting the signed-out chrome before the
 * client-side probe corrects it reads as a flash of the public site.
 */
export function isSessionScopedRoutePath(pathname?: string | null): boolean {
  if (!pathname) return false;
  return SESSION_SCOPED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isTeamRoutePath(pathname?: string | null): boolean {
  return pathname === "/team" || Boolean(pathname?.startsWith("/team/"));
}

export function isEmailVerificationRoutePath(
  pathname?: string | null,
): boolean {
  return pathname === "/auth/verify-email";
}

export function shouldRedirectAuthenticatedEntryPath(path: string): boolean {
  return (
    path === "/" || (path.startsWith("/auth/") && path !== "/auth/change-email")
  );
}

export function isTeamInvitationRoutePath(pathname?: string | null): boolean {
  return Boolean(pathname?.startsWith("/team/invite/"));
}

/** Team member and external contractor invitation pages. */
export function isInvitationRoutePath(pathname?: string | null): boolean {
  return (
    isTeamInvitationRoutePath(pathname) ||
    Boolean(pathname?.startsWith("/external/invite/"))
  );
}

/** App pages, unlike the French SEO pages, follow the browser language. */
export function isBrowserLanguageRoutePath(pathname?: string | null): boolean {
  if (!pathname) return false;
  return (
    isProtectedApplicationRoutePath(pathname) ||
    isInvitationRoutePath(pathname) ||
    ["/auth", "/s", "/share", "/sign"].some((prefix) =>
      pathname.startsWith(`${prefix}/`),
    )
  );
}

export const LANGUAGE_CHOICE_COOKIE = "language_chosen";

/** The `lang` parameter of a link, when it has the shape of a language code. */
export function languageParameter(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  return /^[a-z]{2}(-[a-z]{2})?$/i.test(value) ? value : undefined;
}

const urlLocale = (language: string): "fr" | "en" | undefined =>
  /^fr(-|$)/i.test(language)
    ? "fr"
    : /^en(-|$)/i.test(language)
      ? "en"
      : undefined;

/** French and English are written on any first visit, only the picker's mark makes them a choice. */
export function isChosenLanguage(
  language?: string | null,
  mark?: string | null,
): boolean {
  if (!language) return false;
  return mark === "1" || !urlLocale(language);
}

/** URL locale to redirect to: link parameter, chosen language, browser, then last visit. */
export function redirectLocale(request: {
  locale?: string;
  pathname: string;
  parameter?: string | null;
  cookie?: string | null;
  chosen: boolean;
  acceptLanguage?: string | null;
}): "fr" | "en" | undefined {
  const { locale, pathname, cookie } = request;
  const other = (wanted?: "fr" | "en") =>
    wanted && wanted !== locale ? wanted : undefined;
  const parameter = languageParameter(request.parameter);
  if (parameter) return other(urlLocale(parameter));
  if (cookie && request.chosen) return other(urlLocale(cookie));
  if (isBrowserLanguageRoutePath(pathname)) {
    return locale === "fr" && prefersEnglish(request.acceptLanguage)
      ? "en"
      : undefined;
  }
  return cookie ? other(urlLocale(cookie)) : undefined;
}

export function prefersEnglish(acceptLanguage?: string | null): boolean {
  const language = acceptLanguage?.split(",")[0].split(";")[0].trim();
  if (!language || language === "*") return false;
  return !language.toLowerCase().startsWith("fr");
}

export function isTeamScopedUploadPath(path?: string | null): boolean {
  const safePath = safeRedirectPath(path);
  const parsed = new URL(safePath, LOCAL_URL_BASE);
  return (
    parsed.pathname === "/upload" &&
    (parsed.searchParams.has("teamFolderId") ||
      parsed.searchParams.has("teamId"))
  );
}

export function isProtectedTeamContextPath(path?: string | null): boolean {
  const safePath = safeRedirectPath(path);
  const pathname = new URL(safePath, LOCAL_URL_BASE).pathname;
  return isTeamRoutePath(pathname) || isTeamScopedUploadPath(safePath);
}

export function notifyAuthSessionExpired(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
}

type StoredPostAuthTarget = {
  path: string;
  fragment?: string;
  createdAt: number;
};

function readStoredPostAuthTarget(): StoredPostAuthTarget | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(POST_AUTH_TARGET_STORAGE_KEY);
    if (!raw) return null;

    const stored = JSON.parse(raw) as Partial<StoredPostAuthTarget>;
    const safePath = safeRedirectPath(stored.path);
    const createdAt = stored.createdAt;
    const fragmentIsSafe =
      stored.fragment === undefined ||
      (typeof stored.fragment === "string" &&
        (TEAM_KEY_FRAGMENT.test(stored.fragment) ||
          SIGNING_KEY_FRAGMENT.test(stored.fragment)));

    if (
      safePath !== stored.path ||
      safePath.includes("#") ||
      typeof createdAt !== "number" ||
      Date.now() - createdAt > POST_AUTH_TARGET_TTL_MS ||
      !fragmentIsSafe
    ) {
      window.sessionStorage.removeItem(POST_AUTH_TARGET_STORAGE_KEY);
      return null;
    }

    return {
      path: safePath,
      fragment: stored.fragment,
      createdAt,
    };
  } catch {
    try {
      window.sessionStorage.removeItem(POST_AUTH_TARGET_STORAGE_KEY);
    } catch {
      // Storage can be unavailable in hardened/private browser contexts.
    }
    return null;
  }
}

/**
 * Keep a post-authentication target in per-tab browser storage.
 *
 * A strictly validated E2E key fragment is stored separately from the
 * sign-in URL, so it never crosses the network as a query parameter.
 */
export function rememberPostAuthRedirectTarget(
  path?: string | null,
  options?: { preserveExistingFragmentForSamePath?: boolean },
): void {
  if (typeof window === "undefined") return;

  const safePath = safeRedirectPath(path);
  const fragmentIndex = safePath.indexOf("#");
  const pathWithoutFragment =
    fragmentIndex >= 0 ? safePath.slice(0, fragmentIndex) : safePath;
  const fragment =
    fragmentIndex >= 0 ? safePath.slice(fragmentIndex) : undefined;

  if (pathWithoutFragment === "/") return;

  // The sign-in page itself usually has no hash. Do not let its bookkeeping
  // erase a key that the protected source page already stored for this exact
  // return path before navigating to /auth/signIn.
  if (!fragment && options?.preserveExistingFragmentForSamePath) {
    const existing = readStoredPostAuthTarget();
    if (existing?.path === pathWithoutFragment && existing.fragment) return;
  }

  const stored: StoredPostAuthTarget = {
    path: pathWithoutFragment,
    createdAt: Date.now(),
  };
  const targetPathname = new URL(pathWithoutFragment, LOCAL_URL_BASE).pathname;
  const isTeamKey =
    isTeamRoutePath(targetPathname) &&
    Boolean(fragment && TEAM_KEY_FRAGMENT.test(fragment));
  const isSigningKey =
    targetPathname.startsWith("/sign/") &&
    Boolean(fragment && SIGNING_KEY_FRAGMENT.test(fragment));
  if (fragment && (isTeamKey || isSigningKey)) {
    stored.fragment = fragment;
  }

  try {
    // SECURITY: Intentional per-tab storage for the validated E2E fragment.
    // It never enters a request and is removed when this handoff is consumed.
    window.sessionStorage.setItem(
      POST_AUTH_TARGET_STORAGE_KEY,
      JSON.stringify(stored),
    );
  } catch {
    // Storage may be disabled. The hashless redirect remains safe and usable.
  }
}

/** The provider's return lands on the app root: flag it for the next page. */
export function markOAuthSignIn(): void {
  try {
    window.sessionStorage.setItem(OAUTH_SIGN_IN_STORAGE_KEY, "1");
  } catch {
    // Storage can be unavailable: the user lands on the default page.
  }
}

export function takeOAuthSignInMark(): boolean {
  try {
    const marked = window.sessionStorage.getItem(OAUTH_SIGN_IN_STORAGE_KEY);
    window.sessionStorage.removeItem(OAUTH_SIGN_IN_STORAGE_KEY);
    return marked === "1";
  } catch {
    return false;
  }
}

export function getRememberedPostAuthRedirectPath(): string | null {
  return readStoredPostAuthTarget()?.path ?? null;
}

export function finalizePostAuthRedirectPath(path: string): string {
  const safePath = safeRedirectPath(path);
  const pathWithoutFragment = safePath.split("#", 1)[0];
  const stored = readStoredPostAuthTarget();
  if (!stored || stored.path !== pathWithoutFragment) return safePath;

  try {
    window.sessionStorage.removeItem(POST_AUTH_TARGET_STORAGE_KEY);
  } catch {
    // Best effort. The TTL and exact-path check prevent unsafe reuse.
  }
  return `${pathWithoutFragment}${stored.fragment ?? ""}`;
}

const PROTECTED_APPLICATION_ROUTE_PREFIXES = [
  "/account",
  "/admin",
  "/team",
  "/external",
  "/signing",
  "/notifications",
  "/health",
];

export function isProtectedApplicationRoutePath(
  pathname?: string | null,
): boolean {
  if (!pathname) return false;
  // An invitation link must reach its page: it tells a signed-out visitor
  // whether to sign in or to create the account the invitation is for.
  if (isInvitationRoutePath(pathname)) return false;
  return PROTECTED_APPLICATION_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
