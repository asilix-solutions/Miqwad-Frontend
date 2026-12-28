/** Folds case, diacritics and the Arabic letters people type interchangeably. */
export function foldText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}|ـ/gu, "")
    .replace(/ٱ/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
