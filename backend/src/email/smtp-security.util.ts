import { X509Certificate } from "crypto";
import * as fs from "fs";
import * as tls from "tls";

/** PEM bundle of a private authority trusted for SMTP only. */
export const SMTP_CA_FILE_ENV = "SMTP_TLS_CA_FILE";

type ReadSetting = (key: string) => unknown;

const filled = (value: unknown) =>
  typeof value === "string" ? value.trim() !== "" : Boolean(value);

// Credentials never cross the wire before TLS: implicit TLS on 465, STARTTLS
// required on any other port. A relay without credentials keeps
// opportunistic STARTTLS.
export function smtpTransportSecurity(port: number, authenticated: boolean) {
  const secure = port === 465;
  return { secure, requireTLS: authenticated && !secure };
}

/**
 * Whether a transport in use authenticates: the main account, or the general
 * one when it has its own address and username.
 */
export function smtpCredentialsConfigured(read: ReadSetting) {
  if (filled(read("smtp.username")) || filled(read("smtp.password")))
    return true;
  return (
    filled(read("smtp.generalEmail")) && filled(read("smtp.generalUsername"))
  );
}

/** Unverified certificates were allowed while credentials are configured. */
export function smtpUnverifiedCertificatesWithCredentials(read: ReadSetting) {
  return (
    String(read("smtp.allowUnauthorizedCertificates")) === "true" &&
    smtpCredentialsConfigured(read)
  );
}

/**
 * Default authorities plus the bundle named by SMTP_TLS_CA_FILE, undefined
 * when the variable is not set. Throws when the bundle cannot be used.
 */
export function smtpCertificateAuthorities(
  env: NodeJS.ProcessEnv = process.env,
): string[] | undefined {
  const file = env[SMTP_CA_FILE_ENV]?.trim();
  if (!file) return undefined;
  const bundle = fs.readFileSync(file, "utf8");
  new X509Certificate(bundle);
  return [...tls.getCACertificates("default"), bundle];
}

const SAFE_CODE = /^[A-Z0-9_]{1,64}$/;

/** Error codes and SMTP status only, never the server's text. */
export function smtpFailureReason(error: {
  code?: string;
  originalCode?: string;
  responseCode?: number;
}) {
  const code =
    error?.code && SAFE_CODE.test(error.code) ? error.code : "unknown";
  const parts = [code];
  if (error?.originalCode && SAFE_CODE.test(error.originalCode))
    parts.push(error.originalCode);
  if (error?.responseCode) parts.push(String(error.responseCode));
  return parts.join(" ");
}
