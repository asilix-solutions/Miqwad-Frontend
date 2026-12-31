/**
 * @file Editor schema for the legal documents: what the stored pages use, no more.
 */
import { mergeAttributes, Node, type Extensions } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { LegalVariable } from "./legalHtml";

/** Stored pages group each heading in `<section id>`; invisible to the admin, kept on save. */
const Section = Node.create({
  name: "section",
  group: "block",
  content: "block+",
  addAttributes: () => ({ id: { default: null }, class: { default: null } }),
  parseHTML: () => [{ tag: "section" }],
  renderHTML: ({ HTMLAttributes }) => ["section", HTMLAttributes, 0],
});

interface VariableDisplay {
  value: string;
  label: string;
}

const Variable = Node.create<{ display: Record<LegalVariable, VariableDisplay> | null }>({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,
  addOptions: () => ({ display: null }),
  addAttributes: () => ({
    name: {
      default: "",
      parseHTML: (element) => element.getAttribute("data-variable"),
      renderHTML: ({ name }) => ({ "data-variable": name }),
    },
  }),
  parseHTML: () => [{ tag: "span[data-variable]" }],
  renderHTML: ({ node, HTMLAttributes }) => [
    "span",
    mergeAttributes(HTMLAttributes),
    String(node.attrs.name),
  ],
  // The admin sees the current value, so the page reads the way visitors see it.
  addNodeView() {
    return ({ node }) => {
      const display = this.options.display?.[node.attrs.name as LegalVariable];
      const dom = document.createElement("span");
      dom.className =
        "rounded bg-[var(--color-info-50)] px-1 text-[var(--color-brand-blue)] [box-decoration-break:clone]";
      dom.textContent = display?.value || display?.label || String(node.attrs.name);
      dom.title = display?.label ?? "";
      return { dom };
    };
  },
});

export function legalExtensions(
  display: Record<LegalVariable, VariableDisplay> | null = null,
): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      trailingNode: false,
      link: {
        openOnClick: false,
        HTMLAttributes: { target: null, rel: null, class: null },
      },
    }),
    Section,
    Variable.configure({ display }),
  ];
}

const BLOCK = /^(section|h[1-6]|p|ul|ol|li|div|blockquote|br|hr)$/;

/** Structure, attributes and words of a page, ignoring the source's line breaks. */
function outline(html: string): string {
  const walk = (node: globalThis.Node): string => {
    if (node.nodeType === globalThis.Node.TEXT_NODE) {
      return (node.textContent ?? "").replace(/[ \t\r\n]+/g, " ");
    }
    if (!(node instanceof Element)) return "";
    const tag = node.localName;
    const attributes = [...node.attributes].map((a) => `${a.name}=${a.value}`).sort();
    const inner = [...node.childNodes].map(walk).join("");
    const body = BLOCK.test(tag) ? inner.trim() : inner;
    return `<${[tag, ...attributes].join(" ")}>${body}</${tag}>`;
  };
  const body = new DOMParser().parseFromString(html, "text/html").body;
  return [...body.childNodes]
    .map(walk)
    .join("")
    .replace(/> (?=<\/?(?:section|h\d|p|ul|ol|li)\b)/g, ">");
}

/** True when both hold the same content, whatever their whitespace. */
export function isSamePage(a: string, b: string): boolean {
  return outline(a) === outline(b);
}
