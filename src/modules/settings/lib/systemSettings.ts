/**
 * @file Pure mapping between `/api/system-settings` and the settings form.
 */
import type { RawSystemSettings, SettingsChanges, SettingsTexts, SystemSettings } from "../types";

/** Form field → multipart field name. */
const WIRE_NAMES: Record<keyof SettingsTexts, string> = {
  websiteNameAr: "WebsiteNameAr",
  websiteNameEn: "WebsiteNameEn",
  supportEmail: "SupportEmail",
  privacyPolicyAr: "PrivacyPolicyAr",
  privacyPolicyEn: "PrivacyPolicyEn",
  termsAndConditionsAr: "TermsAndConditionsAr",
  termsAndConditionsEn: "TermsAndConditionsEn",
  websiteConditionsAr: "WebsiteConditionsAr",
  websiteConditionsEn: "WebsiteConditionsEn",
};

export const SETTINGS_TEXT_KEYS = Object.keys(WIRE_NAMES) as (keyof SettingsTexts)[];

/** Relative logo paths belong to the API origin, not the dashboard's. */
function resolveLogoUrl(value: string | null | undefined, apiBaseUrl: string | undefined) {
  if (!value) return null;
  try {
    const page = typeof window === "undefined" ? "http://localhost" : window.location.origin;
    const url = new URL(value, new URL(apiBaseUrl ?? "/api", page).origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function adaptSystemSettings(raw: RawSystemSettings, apiBaseUrl?: string): SystemSettings {
  const texts = {} as SettingsTexts;
  // Multipart sends line breaks as CRLF; text areas work in LF.
  for (const key of SETTINGS_TEXT_KEYS) texts[key] = (raw[key] ?? "").replaceAll("\r\n", "\n");
  return { texts, logoUrl: resolveLogoUrl(raw.brandImageUrl, apiBaseUrl) };
}

/** The edited texts only, so untouched ones are taken from the server at save time. */
export function changedTexts(
  values: SettingsTexts,
  dirty: Partial<Record<keyof SettingsTexts, boolean>>,
): Partial<SettingsTexts> {
  const changes: Partial<SettingsTexts> = {};
  for (const key of SETTINGS_TEXT_KEYS) if (dirty[key]) changes[key] = values[key];
  return changes;
}

/** Whether the server already holds every edited text. */
export function hasTexts(current: SettingsTexts, changes: Partial<SettingsTexts>): boolean {
  return SETTINGS_TEXT_KEYS.every((key) => !(key in changes) || changes[key] === current[key]);
}

/** The update replaces everything: edits go over `current` and every text is sent. */
export function buildSettingsForm(current: SettingsTexts, changes: SettingsChanges): FormData {
  const texts = { ...current, ...changes.texts };
  const form = new FormData();
  for (const key of SETTINGS_TEXT_KEYS) form.append(WIRE_NAMES[key], texts[key]);
  if (changes.logo) form.append("BrandImageFile", changes.logo);
  return form;
}

/** Fills the documented placeholders the way public readers see them. */
export function fillPlaceholders(
  content: string,
  values: { websiteName: string; supportEmail: string; lastUpdated: string },
): string {
  return content
    .replaceAll("{{WebsiteName}}", values.websiteName)
    .replaceAll("{{SupportEmail}}", values.supportEmail)
    .replaceAll("{{LastUpdated}}", values.lastUpdated);
}
