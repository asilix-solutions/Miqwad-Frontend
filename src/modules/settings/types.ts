/**
 * @file Platform settings (`/api/system-settings`): names, logo, support email
 * and the bilingual legal documents. One set for the whole platform.
 */

/** Wire shape of `GET /api/system-settings/admin`. */
export interface RawSystemSettings {
  websiteNameAr?: string | null;
  websiteNameEn?: string | null;
  brandImageUrl?: string | null;
  supportEmail?: string | null;
  privacyPolicyAr?: string | null;
  privacyPolicyEn?: string | null;
  termsAndConditionsAr?: string | null;
  termsAndConditionsEn?: string | null;
  websiteConditionsAr?: string | null;
  websiteConditionsEn?: string | null;
  updatedAt?: string | null;
}

/** Every text the update replaces. The server clears whichever one is left out. */
export interface SettingsTexts {
  websiteNameAr: string;
  websiteNameEn: string;
  supportEmail: string;
  privacyPolicyAr: string;
  privacyPolicyEn: string;
  termsAndConditionsAr: string;
  termsAndConditionsEn: string;
  websiteConditionsAr: string;
  websiteConditionsEn: string;
}

export interface SystemSettings {
  texts: SettingsTexts;
  logoUrl: string | null;
}

export interface SettingsChanges {
  /** Only the texts the admin edited. */
  texts: Partial<SettingsTexts>;
  /** A new logo. The current one stays when absent. */
  logo?: File;
}

export type SettingsDocument = "privacyPolicy" | "termsAndConditions" | "websiteConditions";
