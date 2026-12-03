import { createHash, randomBytes } from "crypto";
import type { Response } from "express";

export const PKCE_COOKIE_SUFFIX = "verifier";

const VERIFIER_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createPkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: pkceChallengeOf(verifier) };
}

export function pkceChallengeOf(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function isPkceVerifier(value: unknown): value is string {
  return typeof value === "string" && VERIFIER_PATTERN.test(value);
}

export function startProviderPkce(
  response: Pick<Response, "cookie" | "clearCookie">,
  provider: string,
  maxAge: number,
  secure: boolean,
): string | undefined {
  const name = `oauth_${provider}_${PKCE_COOKIE_SUFFIX}`;
  if (process.env.OAUTH_PROVIDER_PKCE_ENABLED === "false") {
    clearProviderPkce(response, provider, secure);
    return undefined;
  }
  const { challenge, verifier } = createPkcePair();
  response.cookie(name, verifier, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge,
  });
  return challenge;
}

export function clearProviderPkce(
  response: Pick<Response, "clearCookie">,
  provider: string,
  secure: boolean,
) {
  response.clearCookie(`oauth_${provider}_${PKCE_COOKIE_SUFFIX}`, {
    httpOnly: true,
    secure,
    sameSite: "lax",
  });
}
