/**
 * @file String conversions between the stored legal HTML and the editor's HTML.
 *
 * The backend stores `{{Name}}` placeholders; the editor shows each as one
 * unbreakable chip, carried as `<span data-variable="Name">`.
 */

export const LEGAL_VARIABLES = ["WebsiteName", "SupportEmail", "LastUpdated"] as const;
export type LegalVariable = (typeof LEGAL_VARIABLES)[number];

const TOKEN = new RegExp(`\\{\\{(${LEGAL_VARIABLES.join("|")})\\}\\}`, "g");
const CHIP = /<span data-variable="(\w+)">[^<]*<\/span>/g;

function plainTextToHtml(text: string): string {
  const escaped = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return escaped
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line) => `<p>${line.trim()}</p>`)
    .join("");
}

export function toEditorHtml(stored: string): string {
  const html = /<[a-z][^>]*>/i.test(stored) ? stored : plainTextToHtml(stored);
  // Even parts are text. Placeholders inside a tag (a link's address) stay as they are.
  return html
    .split(/(<[^>]*>)/)
    .map((part, index) =>
      index % 2 ? part : part.replace(TOKEN, '<span data-variable="$1">$1</span>'),
    )
    .join("");
}

export function fromEditorHtml(html: string): string {
  const seenIds = new Set<string>();
  const stored = html
    .replace(CHIP, "{{$1}}")
    // The editor wraps list items in paragraphs; the stored pages do not.
    .replace(/<li><p>((?:(?!<\/?p>)[\s\S])*)<\/p>(?=<\/li>|<[uo]l)/g, "<li>$1")
    // Splitting a section copies its id, and an id may appear only once.
    .replace(/<section id="([^"]*)"/g, (tag, id: string) => {
      if (seenIds.has(id)) return "<section";
      seenIds.add(id);
      return tag;
    });
  return stored.replace(/<\/?(?:p|section)>/g, "").trim() ? stored : "";
}

/** Replaces the placeholders in a link address with their current values, and back. */
export function fillVariables(text: string, values: Record<LegalVariable, string>): string {
  return text.replace(TOKEN, (_, name: LegalVariable) => values[name]);
}

/** Admins type addresses without a scheme: an email becomes `mailto:`, the rest `https://`. */
export function toLinkAddress(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^(https?:\/\/|mailto:|tel:)./i.test(value)) return value;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`;
  return /^[^:]+\.[^:]+$/.test(value) ? `https://${value}` : null;
}
