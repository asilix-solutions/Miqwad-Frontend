/** SAR amount as the backend sends it: two decimals, grouped thousands. */
export function formatCurrency(value: number | undefined, language: string): string {
  const amount = value ?? 0;
  return new Intl.NumberFormat(language === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency: "SAR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
