/**
 * @file errorKeys.ts
 * @description Reads machine-readable backend error keys from an error envelope.
 */

// Backend error keys look like "Order.NotFound" / "TowTruckDriver.Busy".
const ERROR_KEY = /^[A-Za-z]+(\.[A-Za-z]+)+$/;

/**
 * Collect backend error keys without assuming one envelope shape: a top-level
 * `code`/`errorCode`/`key`, `errors` items that are keys or `{ code | key }`
 * objects, or the keys of an `errors` object. Only key-shaped strings are kept.
 */
export function collectErrorKeys(payload: unknown): string[] | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const found: string[] = [];
  const add = (value: unknown) => {
    if (typeof value === "string" && ERROR_KEY.test(value.trim())) found.push(value.trim());
  };
  const record = payload as Record<string, unknown>;
  add(record.code);
  add(record.errorCode);
  add(record.key);
  const errors = record.errors;
  if (Array.isArray(errors)) {
    for (const item of errors) {
      if (typeof item === "string") add(item);
      else if (item && typeof item === "object") {
        const entry = item as Record<string, unknown>;
        add(entry.code);
        add(entry.key);
        add(entry.errorCode);
      }
    }
  } else if (errors && typeof errors === "object") {
    Object.keys(errors).forEach(add);
  }
  return found.length ? [...new Set(found)] : undefined;
}
