/**
 * Record-payout form rules (guide §4.3). Server rules are re-checked by the
 * backend; these give immediate, field-level feedback in the same terms.
 */
import { z } from "zod";

export const RECEIPT_ACCEPT = "image/jpeg,image/png,image/gif,image/webp,application/pdf";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const IMAGE_EXTENSIONS = /\.(jpe?g|png|gif|webp)$/i;
export const RECEIPT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_PDF_MAX_BYTES = 25 * 1024 * 1024;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Local `YYYY-MM-DDTHH:mm` for a `datetime-local` input. */
export function toDateTimeLocal(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Accepts `1234.5`, `1234.50` or `1,234.50`; always `.` as the decimal separator. */
export function parseAmountInput(value: string): number | null {
  const normalized = value.replace(/,/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

export function hasAtMostTwoDecimals(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value.replace(/,/g, "").trim());
}

export function receiptError(
  file: File,
): "receiptType" | "receiptImageSize" | "receiptPdfSize" | null {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const isImage = IMAGE_TYPES.has(file.type) || IMAGE_EXTENSIONS.test(file.name);
  if (!isPdf && !isImage) return "receiptType";
  if (isImage && !isPdf && file.size > RECEIPT_IMAGE_MAX_BYTES) return "receiptImageSize";
  if (isPdf && file.size > RECEIPT_PDF_MAX_BYTES) return "receiptPdfSize";
  return null;
}

/** Validation keys are relative to `dealerFinance.recordPayout.validation`. */
export function createPayoutFormSchema(balanceDue: number, now: () => Date = () => new Date()) {
  return z
    .object({
      amount: z.string(),
      paidAt: z.string(),
      reference: z.string(),
      notes: z.string(),
      receipt: z.instanceof(File).nullable(),
    })
    .superRefine((values, ctx) => {
      const amount = parseAmountInput(values.amount);
      if (amount === null || amount <= 0) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "amountRequired" });
      } else if (!hasAtMostTwoDecimals(values.amount)) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "amountDecimals" });
      } else if (Math.round(amount * 100) > Math.round(balanceDue * 100)) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "amountExceeds" });
      }
      const paidAt = values.paidAt ? new Date(values.paidAt) : null;
      if (!paidAt || Number.isNaN(paidAt.getTime())) {
        ctx.addIssue({ code: "custom", path: ["paidAt"], message: "paidAtRequired" });
      } else if (paidAt.getTime() > now().getTime()) {
        ctx.addIssue({ code: "custom", path: ["paidAt"], message: "paidAtFuture" });
      }
      const reference = values.reference.trim();
      if (!reference) {
        ctx.addIssue({ code: "custom", path: ["reference"], message: "referenceRequired" });
      } else if (reference.length > 100) {
        ctx.addIssue({ code: "custom", path: ["reference"], message: "referenceMax" });
      }
      if (values.notes.trim().length > 500) {
        ctx.addIssue({ code: "custom", path: ["notes"], message: "notesMax" });
      }
      if (values.receipt) {
        const error = receiptError(values.receipt);
        if (error) ctx.addIssue({ code: "custom", path: ["receipt"], message: error });
      }
    });
}

export type PayoutFormValues = z.infer<ReturnType<typeof createPayoutFormSchema>>;

/**
 * Whether a payout can be recorded now (guide §8.4). Only `balanceDue` (received
 * sales less payouts) caps a payout; `outstandingBalance` also counts paid orders
 * still in delivery, so a positive outstanding with nothing due means "wait".
 */
export type PayoutAvailability = "payable" | "awaitingDelivery" | "nothingDue";

export function payoutAvailability(
  balanceDue: number,
  outstandingBalance: number | null | undefined,
): PayoutAvailability {
  if (balanceDue > 0) return "payable";
  return outstandingBalance !== null && outstandingBalance !== undefined && outstandingBalance > 0
    ? "awaitingDelivery"
    : "nothingDue";
}
