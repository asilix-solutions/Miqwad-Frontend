/**
 * Bracket-safe text for the canvas-rendered finance PDFs.
 *
 * Inside right-to-left text a bracket is drawn mirrored: the logical "(" that
 * opens "(قبل الضريبة)" shows as ")" — in the DOM, which places the glyph,
 * and in canvas `fillText`, which paints it. Canvas mirroring is not reliable
 * on every platform: an export from Chrome on Windows painted these brackets
 * unmirrored (reversed). So every bracket that resolves right-to-left is
 * written already mirrored inside its own left-to-right isolate: the DOM
 * keeps its position, and the canvas paints the visible glyph as-is.
 *
 * Bracket direction follows the Unicode bidi rules for paired brackets (N0)
 * and neutrals (N1/N2) closely enough for labels, names and order numbers.
 */

type Strong = "L" | "R" | null;

const MIRROR: Record<string, string> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
};
const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const LTR_LETTER = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;
const DIGIT = /[0-9\u0660-\u0669\u06F0-\u06F9]/;

/** Strong direction of one character for bracket resolution (digits count as R, rule N0). */
function strongOf(char: string): Strong {
  if (RTL_LETTER.test(char)) return "R";
  if (LTR_LETTER.test(char)) return "L";
  if (DIGIT.test(char)) return "R";
  return null;
}

/** Paragraph direction the way `dir="auto"` picks it: the first strong letter. */
export function autoDirection(text: string): "rtl" | "ltr" {
  for (const char of text) {
    if (RTL_LETTER.test(char)) return "rtl";
    if (LTR_LETTER.test(char)) return "ltr";
  }
  return "ltr";
}

function strongBefore(chars: string[], index: number): Strong {
  for (let i = index - 1; i >= 0; i--) {
    const strong = strongOf(chars[i]);
    if (strong) return strong;
  }
  return "R"; // start of an RTL paragraph
}

function strongAfter(chars: string[], index: number): Strong {
  for (let i = index + 1; i < chars.length; i++) {
    const strong = strongOf(chars[i]);
    if (strong) return strong;
  }
  return "R"; // end of an RTL paragraph
}

/** Indexes of the brackets that resolve right-to-left in an RTL paragraph. */
export function rtlBracketIndexes(text: string): Set<number> {
  const chars = [...text];
  const resolved = new Map<number, Strong>();
  const stack: { index: number; close: string }[] = [];
  chars.forEach((char, index) => {
    if (OPENERS[char]) {
      stack.push({ index, close: OPENERS[char] });
      return;
    }
    if (!MIRROR[char]) return;
    const at = stack.map((entry) => entry.close).lastIndexOf(char);
    if (at < 0) return;
    const open = stack[at].index;
    stack.length = at;
    const inside = chars.slice(open + 1, index).map(strongOf);
    let direction: Strong;
    if (inside.includes("R")) direction = "R";
    else if (inside.includes("L")) direction = strongBefore(chars, open) === "R" ? "R" : "L";
    else direction = null; // no strong text inside: plain neutrals (below)
    if (direction) {
      resolved.set(open, direction);
      resolved.set(index, direction);
    }
  });
  const result = new Set<number>();
  chars.forEach((char, index) => {
    if (!MIRROR[char]) return;
    const direction =
      resolved.get(index) ??
      (strongBefore(chars, index) === "L" && strongAfter(chars, index) === "L" ? "L" : "R");
    if (direction === "R") result.add(index);
  });
  return result;
}

/**
 * Fills `node` with `text`, choosing its direction like `dir="auto"` and
 * pre-mirroring RTL brackets. Text is only ever set via `textContent`.
 */
export function setBidiText(node: HTMLElement, text: string): void {
  node.dir = "auto";
  node.replaceChildren();
  if (autoDirection(text) !== "rtl" || !/[()[\]{}]/.test(text)) {
    node.textContent = text;
    return;
  }
  const mirrored = rtlBracketIndexes(text);
  let run = "";
  [...text].forEach((char, index) => {
    if (!mirrored.has(index)) {
      run += char;
      return;
    }
    if (run) node.append(document.createTextNode(run));
    run = "";
    const bracket = document.createElement("span");
    bracket.dir = "ltr";
    bracket.textContent = MIRROR[char];
    node.append(bracket);
  });
  if (run) node.append(document.createTextNode(run));
}
