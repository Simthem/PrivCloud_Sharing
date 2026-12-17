import type { NextRequest } from "next/server";

export type SessionIdentity = { isAdmin: boolean; email: string };

/** The signed-in account as the API sees it, null when it cannot tell. */
export async function readSessionIdentity(
  request: Pick<NextRequest, "cookies" | "headers">,
): Promise<SessionIdentity | null> {
  const accessToken = request.cookies.get("access_token")?.value;
  if (!accessToken) return null;
  const origin = process.env.API_URL || "http://127.0.0.1:8080";
  const headers = new Headers({
    cookie: `access_token=${encodeURIComponent(accessToken)}`,
  });
  // Request limits apply to the visitor, not to this server.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) headers.set("x-forwarded-for", forwarded);
  try {
    const response = await fetch(`${origin}/api/users/me`, {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) return null;
    const account: unknown = await response.json();
    if (!account || typeof account !== "object") return null;
    const { isAdmin, email } = account as Record<string, unknown>;
    if (typeof isAdmin !== "boolean" || typeof email !== "string") return null;
    return { isAdmin, email };
  } catch {
    return null;
  }
}
