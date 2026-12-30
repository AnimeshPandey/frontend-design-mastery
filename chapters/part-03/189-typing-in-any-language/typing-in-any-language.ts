/**
 * Text input that works for people who compose characters, type emoji, or
 * write with accents: Enter that means send, a search that waits for a whole
 * word, counts that say what they count, a caret that stays, and matching that
 * does not change the word.
 */

/** The parts of a `KeyboardEvent` that decide what Enter means. */
export type KeyLike = { key: string; keyCode?: number; isComposing?: boolean; shiftKey?: boolean };

/**
 * True when Enter means "send" and not "take this word". `isComposing` covers
 * the standard order of events. Key code 229 covers the order where
 * `compositionend` arrives first and the flag is already false.
 */
export function isSubmitEnter(event: KeyLike): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}

/**
 * Calls `search` for finished text only. Feed it the three events of a text
 * field. It does not matter whether the last `input` comes before or after
 * `compositionend`: the same value is searched once.
 */
export function composingSearch(search: (query: string) => void) {
  let composing = false;
  let last = "";
  const run = (value: string) => {
    if (value === last) return;
    last = value;
    search(value);
  };
  return {
    input(value: string) {
      if (!composing) run(value);
    },
    compositionstart() {
      composing = true;
    },
    compositionend(value: string) {
      composing = false;
      run(value);
    },
    /** Call this when the app changes the field itself, after a send or a clear. */
    reset() {
      composing = false;
      last = "";
    },
  };
}

export type Lengths = { units: number; points: number; graphemes: number; bytes: number };

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const graphemesOf = (text: string) => Array.from(segmenter.segment(text), (part) => part.segment);

/** Four answers to "how long is it?". */
export function lengths(text: string): Lengths {
  return {
    units: text.length,
    points: [...text].length,
    graphemes: graphemesOf(text).length,
    bytes: new TextEncoder().encode(text).length,
  };
}

/** The first `max` characters as a reader counts them, never half of one. */
export function truncateGraphemes(text: string, max: number): string {
  return graphemesOf(text).slice(0, Math.max(0, max)).join("");
}

const isDigit = (char: string) => /\p{Nd}/u.test(char);

/** A decimal digit of any script as "0" to "9". Digits come in runs of ten, in order. */
function toAsciiDigit(char: string): string {
  const code = char.codePointAt(0)!;
  let first = code;
  while (isDigit(String.fromCodePoint(first - 1))) first -= 1;
  return String((code - first) % 10);
}

/** The digits of a text as ASCII, with everything else removed. */
const asciiDigits = (text: string) => text.replace(/\p{Nd}/gu, toAsciiDigit).replace(/[^0-9]/g, "");

/**
 * Reformats a field of digits and says where the caret belongs: after the same
 * number of digits as before. Digits of any script go in and ASCII digits come
 * out. `format` gets the digits only and may add separators, never digits.
 */
export function keepCaret(typed: string, caret: number, format: (digits: string) => string) {
  const before = asciiDigits(typed.slice(0, caret)).length;
  const value = format(asciiDigits(typed));
  let at = 0;
  for (let seen = 0; at < value.length && seen < before; at++) {
    if (/\d/.test(value[at]!)) seen += 1;
  }
  return { value, caret: at };
}

/**
 * A key for loose matching: the same key whether the text arrived composed or
 * decomposed, in any case, with or without accents on Latin letters. Marks on
 * other scripts stay, because in many of them they change the word.
 */
export function matchKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{Mn}+/gu, "$1")
    .normalize("NFC")
    .toLowerCase()
    // Greek writes sigma differently at the end of a word. It is one letter.
    .replace(/\u03c2/g, "\u03c3");
}

/** The longest run of whole characters whose UTF-8 form fits in `maxBytes`. */
export function truncateToBytes(text: string, maxBytes: number): string {
  if (!Number.isInteger(maxBytes) || maxBytes < 0) throw new RangeError("maxBytes must be a whole number, 0 or more");
  const encoder = new TextEncoder();
  let used = 0;
  let out = "";
  for (const part of graphemesOf(text)) {
    used += encoder.encode(part).length;
    if (used > maxBytes) break;
    out += part;
  }
  return out;
}

/**
 * Where `query` first matches `text` by `matchKey`, as UTF-16 offsets into the
 * original text, so the caller can mark it. Matches start and end between
 * characters.
 */
export function highlightRange(text: string, query: string): [number, number] | null {
  const wanted = matchKey(query);
  if (!wanted) return null;
  // Where each character starts, in the original and in the key.
  const starts: number[] = [];
  const keyStarts: number[] = [];
  let key = "";
  let at = 0;
  for (const part of graphemesOf(text)) {
    starts.push(at);
    keyStarts.push(key.length);
    key += matchKey(part);
    at += part.length;
  }
  starts.push(at);
  keyStarts.push(key.length);
  for (let from = key.indexOf(wanted); from !== -1; from = key.indexOf(wanted, from + 1)) {
    const first = keyStarts.indexOf(from);
    const end = keyStarts.indexOf(from + wanted.length);
    if (first !== -1 && end !== -1) return [starts[first]!, starts[end]!];
  }
  return null;
}
