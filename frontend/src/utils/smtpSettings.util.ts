import type { AdminConfig, UpdateConfig } from "../types/config.type";

/**
 * Unverified certificates allowed while SMTP credentials are configured, as
 * shown by the form. The server ignores the option in that case.
 */
export function smtpUnverifiedCertificatesWithCredentials(
  variables: AdminConfig[],
  updated: UpdateConfig[],
) {
  const item = (key: string) =>
    variables.find((variable) => variable.key === key);
  const filled = (key: string) => {
    const variable = item(key);
    if (!variable) return false;
    if (String(variable.value ?? "").trim()) return true;
    return !!variable.isSet && !updated.some((change) => change.key === key);
  };
  const credentials =
    filled("smtp.username") ||
    filled("smtp.password") ||
    (filled("smtp.generalEmail") && filled("smtp.generalUsername"));
  return (
    credentials &&
    String(item("smtp.allowUnauthorizedCertificates")?.value) === "true"
  );
}
