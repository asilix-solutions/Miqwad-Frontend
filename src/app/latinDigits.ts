/**
 * @file latinDigits.ts
 *
 * Product rule (2026-12-09): every Maqwad dashboard shows Western digits
 * (0-9) and Western separators ("." decimal, "," grouping), in Arabic too.
 *
 * Arabic locales ("ar", "ar-SA", …) default to Arabic-Indic digits
 * (٠-٩) and Arabic separators (٫ ٬) in the browser's Intl APIs. More than 40
 * files, plus i18next and third-party components (charts, pickers), format
 * through `Intl` or `toLocaleString`, so the rule is enforced once here
 * instead of page by page: every formatter is created with
 * `numberingSystem: "latn"`. Locale-specific wording (month names, AM/PM,
 * percent placement, RTL marks) is untouched.
 *
 * Installed once in `main.tsx` before the app renders. Idempotent.
 */

const LATIN = "latn";
const INSTALLED = Symbol.for("maqwad.latinDigits");

type WithNumbering<T> = T & { numberingSystem?: string };

function withLatin<T extends object>(options: T | undefined): WithNumbering<T> {
  return { ...(options ?? ({} as T)), numberingSystem: LATIN };
}

function patchConstructor<C extends abstract new (...args: never[]) => unknown>(
  owner: Record<string, unknown>,
  name: string,
): void {
  const Native = owner[name] as C & { supportedLocalesOf?: unknown };
  if (typeof Native !== "function") return;

  // Callable with or without `new`, like the native Intl constructors.
  function LatinFormat(locales?: string | string[], options?: object) {
    return new (Native as unknown as new (l?: string | string[], o?: object) => unknown)(
      locales,
      withLatin(options),
    );
  }
  LatinFormat.prototype = (Native as unknown as { prototype: unknown }).prototype;
  Object.defineProperty(LatinFormat, "supportedLocalesOf", {
    value: Native.supportedLocalesOf,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(LatinFormat, "name", { value: name, configurable: true });
  owner[name] = LatinFormat;
}

function patchMethod(proto: object, name: string): void {
  const target = proto as Record<string, unknown>;
  const native = target[name] as (this: unknown, ...args: unknown[]) => string;
  if (typeof native !== "function") return;
  Object.defineProperty(proto, name, {
    value: function (this: unknown, locales?: string | string[], options?: object) {
      return native.call(this, locales, withLatin(options));
    },
    configurable: true,
    writable: true,
  });
}

export function installLatinDigits(): void {
  const intl = Intl as unknown as Record<string | symbol, unknown>;
  if (intl[INSTALLED]) return;
  intl[INSTALLED] = true;

  patchConstructor(intl as Record<string, unknown>, "NumberFormat");
  patchConstructor(intl as Record<string, unknown>, "DateTimeFormat");
  patchConstructor(intl as Record<string, unknown>, "RelativeTimeFormat");

  // These do not go through the (patched) global constructors.
  patchMethod(Number.prototype, "toLocaleString");
  patchMethod(BigInt.prototype, "toLocaleString");
  patchMethod(Date.prototype, "toLocaleString");
  patchMethod(Date.prototype, "toLocaleDateString");
  patchMethod(Date.prototype, "toLocaleTimeString");
}
