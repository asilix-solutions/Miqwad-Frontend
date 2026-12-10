/**
 * @file Maps dealer-form error responses onto the wizard. Used by the
 * public signup (POST /api/auth/register/dealer) and the admin "Add dealer"
 * page (POST /api/Users, role 2), which share one error envelope.
 *
 * Backend contract (Dec 2026):
 *  - 400 validation → `errors`: FLAT list of already-localized strings
 *    (Arabic or English, per Accept-Language), not keyed by field.
 *  - 400 business rule (e.g. VAT missing while Registered) → `message`.
 *  - 409 conflict (email, phone, company name, VAT number, commercial
 *    register already used) → `message`.
 *
 * Because messages are free text, field matching is a best-effort keyword
 * lookup in both languages. A message that matches nothing still shows in
 * the error summary — nothing the server says is ever dropped.
 */

import { AppError } from "@shared/types/api";
import {
  DEALER_STEPS,
  dealerStepOfField,
  type DealerFieldName,
  type DealerStepDefinition,
} from "./dealerRegisterSchema";

/**
 * Ordered: the first rule that matches wins. More specific phrases come
 * first (e.g. "postal code" / "الرمز البريدي" before email's "البريد",
 * "account holder" before bank name, "confirm password" before password).
 */
const FIELD_RULES: ReadonlyArray<{ field: DealerFieldName; pattern: RegExp }> = [
  { field: "iban", pattern: /iban|آيبان|ايبان|الآيبان|الايبان/i },
  { field: "vatNumber", pattern: /\bvat\b|القيمة المضافة|الرقم الضريبي|رقم ضريبي/i },
  { field: "taxRegistrationStatus", pattern: /\btax\b|ضريب/i },
  { field: "commercialRegister", pattern: /commercial\s*regist|السجل التجاري|سجل تجاري/i },
  { field: "postalCode", pattern: /postal|zip\s*code|الرمز البريدي/i },
  { field: "additionalNumber", pattern: /additional|الرقم الإضافي|الرقم الاضافي|إضافي/i },
  { field: "buildingNumber", pattern: /building|رقم المبنى|المبنى/i },
  { field: "bankAccountHolderName", pattern: /holder|صاحب الحساب|اسم صاحب/i },
  { field: "bankName", pattern: /\bbank\b|البنك|المصرف/i },
  { field: "companyName", pattern: /company|المنشأة|الشركة/i },
  { field: "confirmPassword", pattern: /confirm|تأكيد كلمة المرور/i },
  { field: "password", pattern: /password|كلمة المرور/i },
  { field: "email", pattern: /e-?mail|البريد الإلكتروني|البريد الالكتروني/i },
  { field: "phone", pattern: /phone|mobile|الجوال|الهاتف|رقم الهاتف/i },
  { field: "identityNumber", pattern: /identity|national\s*id|الهوية/i },
  { field: "street", pattern: /street|الشارع/i },
  { field: "district", pattern: /district|(^|[\s"'«(])الحي($|[\s"'»),.،:])/i },
  { field: "city", pattern: /\bcity\b|المدينة/i },
  { field: "fullName", pattern: /full\s*name|الاسم الكامل|الاسم/i },
  { field: "termsOfServiceAccepted", pattern: /terms|الشروط/i },
];

export function matchDealerFieldFromMessage(message: string): DealerFieldName | null {
  return FIELD_RULES.find((rule) => rule.pattern.test(message))?.field ?? null;
}

export interface DealerServerErrorResolution {
  /** Every server message, verbatim, for the error summary. */
  messages: string[];
  /** Messages tied to a field shown in this form (first message per field). */
  fieldErrors: Array<{ field: DealerFieldName; message: string }>;
  /**
   * Step the user should be moved to: the earliest step holding a matched
   * field, else the last (review) step, where submit happened.
   */
  targetStep: number;
  status: number | undefined;
}

export function resolveDealerServerError(
  err: unknown,
  steps: ReadonlyArray<DealerStepDefinition> = DEALER_STEPS,
): DealerServerErrorResolution {
  const status = err instanceof AppError ? err.status : undefined;
  const list = err instanceof AppError && err.errors && err.errors.length > 0 ? err.errors : null;

  // Network / unexpected failures have no localized server text worth mapping.
  const messages =
    list ?? (status !== undefined && err instanceof Error && err.message ? [err.message] : []);

  const fieldErrors: DealerServerErrorResolution["fieldErrors"] = [];
  for (const message of messages) {
    const field = matchDealerFieldFromMessage(message);
    // A field this form doesn't show (e.g. password on the admin form) is
    // left to the summary only.
    if (
      field &&
      dealerStepOfField(field, steps) >= 0 &&
      !fieldErrors.some((e) => e.field === field)
    ) {
      fieldErrors.push({ field, message });
    }
  }

  const targetStep = fieldErrors.length
    ? Math.min(...fieldErrors.map((e) => dealerStepOfField(e.field, steps)))
    : steps.length - 1;

  return { messages, fieldErrors, targetStep, status };
}
