/** Dealer label for headings and actions; falls back to the id when the name is missing. */
export function dealerDisplayName(
  dealer: { dealerId: number; dealerName: string | null },
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  return (
    dealer.dealerName?.trim() || t("dealerFinance.admin.unnamedDealer", { id: dealer.dealerId })
  );
}

/** Supplier label (`name` is the company name, or the full name when there is none). */
export function supplierDisplayName(
  supplier: { id: number; name: string | null },
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  return dealerDisplayName({ dealerId: supplier.id, dealerName: supplier.name }, t);
}
