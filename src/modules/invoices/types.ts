/**
 * @file types.ts
 * @description Rich read-only contract supplied from live verification.
 * Dates retain the timezone-less representation; amounts are server-authoritative.
 */
export interface InvoiceFacility {
  name: string | null;
  taxIdNumber: string | null;
  commercialRegister: string | null;
  address: string | null;
}
export interface InvoiceBuyer {
  name: string | null;
  vatNumber: string | null;
  address: string | null;
  commercialRegister: string | null;
}
export interface InvoiceLineItem {
  id: number;
  providerServiceId: number;
  serviceName: string | null;
  providerName: string | null;
  price: number;
  quantity: number;
  /** Observed monetary discount, not a percentage. */
  offer: number | null;
  offerName: string | null;
  grossAmount: number;
  netAmount: number;
  /*
   * Newer per-line fields in the current Swagger contract. Optional because the
   * live payload has not been re-verified since the 2026-09-12 capture.
   */
  itemDiscount?: number | null;
  discountName?: string | null;
  netPreTaxAmount?: number | null;
  taxRate?: number | null;
  taxAmount?: number | null;
  lineTotal?: number | null;
  /** Miqwad commission rate applied to this line, as a percentage (10 = 10%). */
  appliedCommercialRate?: number | null;
  /** Miqwad's share of this line and the seller's remaining entitlement (SAR). */
  miqwadShare?: number | null;
  merchantEntitlement?: number | null;
}
/**
 * Swagger lists `InvoiceType` as 1 | 2 and its generated example names value 1
 * "Simplified" (the example generator names value 1 for every enum in this API).
 * Some serializers send the name instead of the number, so both are accepted.
 * TODO(backend): confirm 2 = Standard (B2B tax invoice) on a live record.
 */
export type InvoiceType = number | string;

/** List and detail share this entity; no duplicate presentation type is needed. */
export interface Invoice {
  id: number;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  buyerId: number | null;
  sellerId: number | null;
  orderId: number | null;
  customerName: string;
  orderNumber: string | null;
  issueDate: string;
  supplyDate: string;
  /** Observed sum of quantities; items.length is the number of lines. */
  itemCount: number;
  qrCode: string;
  facilityInformation: InvoiceFacility;
  buyerInformation: InvoiceBuyer | null;
  items: InvoiceLineItem[];
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  /** Fractional rate: 0.15 is displayed as 15%. */
  taxRate: number;
  taxAmount: number;
  totalPrice: number;
  /** Self-billed: Miqwad issued the invoice on the seller's behalf. */
  isSelfBilled?: boolean | null;
  couponDiscountAmount?: number | null;
  couponCode?: string | null;
  roundingAmount?: number | null;
}
export interface InvoicesListParams {
  pageNumber?: number;
  pageSize?: number;
  /** Existing implementation supports amount sorting; new fields need probes. */
  sortBy?: "totalPrice";
  sortDescending?: boolean;
  /** Exact id match. One field per request; an unsupported field answers 400. */
  filter?: InvoicePartyFilter;
}
export interface InvoicePartyFilter {
  by: "sellerId" | "buyerId";
  id: number;
}
