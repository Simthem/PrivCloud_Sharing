import { Request } from "express";

export type MailLanguage = "fr" | "en";

/** French or English from a locale such as "fr-FR", "en", "de-DE" (English). */
export function mailLanguageOf(value: unknown): MailLanguage | null {
  if (typeof value !== "string") return null;
  const tag = value.trim().toLowerCase();
  if (!/^[a-z]{2,3}(?:[-_][a-z0-9]{1,8})*$/.test(tag)) return null;
  return tag.startsWith("fr") ? "fr" : "en";
}

/** The language the account uses on the site, then the one of its device. */
export function requestMailLanguage(request: Request): MailLanguage | null {
  const chosen = mailLanguageOf(request.cookies?.language);
  if (chosen) return chosen;
  const header = request.headers?.["accept-language"];
  const first = typeof header === "string" ? header.split(",", 1)[0] : "";
  return mailLanguageOf(first.split(";", 1)[0]);
}

/** One language when the recipient's is known, both otherwise. */
export function localizedText(
  language: MailLanguage | null | undefined,
  fr: string,
  en: string,
) {
  if (language === "fr") return fr;
  if (language === "en") return en;
  return `${fr}\n\n---\n\n${en}`;
}

export function localizedSubject(
  language: MailLanguage | null | undefined,
  fr: string,
  en: string,
) {
  if (language === "fr") return fr;
  if (language === "en") return en;
  return `${fr} / ${en}`;
}
