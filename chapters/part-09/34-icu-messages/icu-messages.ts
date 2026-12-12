/**
 * ICU-like plural/select message formatter with safe interpolation.
 */

export type PluralForms = {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
};

export type Catalog = Record<string, string | PluralForms | SelectForms>;

export type SelectForms = {
  select: Record<string, string>;
  other: string;
};

export type FormatResult = {
  text: string;
  /** Count of unsafe HTML sinks prevented (escaped). */
  escaped: number;
};

const UNSAFE = /[<>&"']/g;
const ESC: Record<string, string> = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(s: string): { text: string; escaped: number } {
  let escaped = 0;
  const text = s.replace(UNSAFE, (ch) => {
    escaped++;
    return ESC[ch] ?? ch;
  });
  return { text, escaped };
}

function pickPlural(n: number, forms: PluralForms, locale: string): string {
  // Simplified English/Polish-ish rules for demo.
  if (locale.startsWith("pl")) {
    if (n === 0 && forms.zero) return forms.zero;
    if (n === 1 && forms.one) return forms.one;
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14) && forms.few) {
      return forms.few;
    }
    return forms.many ?? forms.other;
  }
  if (n === 0 && forms.zero) return forms.zero;
  if (n === 1 && forms.one) return forms.one;
  return forms.other;
}

function isPlural(v: unknown): v is PluralForms {
  return !!v && typeof v === "object" && "other" in v && !("select" in v);
}

function isSelect(v: unknown): v is SelectForms {
  return !!v && typeof v === "object" && "select" in v;
}

export function formatMessage(
  catalog: Catalog,
  key: string,
  vars: Record<string, string | number> = {},
  locale = "en",
): FormatResult {
  const entry = catalog[key];
  if (entry === undefined) return { text: key, escaped: 0 };

  let template: string;
  if (typeof entry === "string") {
    template = entry;
  } else if (isSelect(entry)) {
    const sel = String(vars.select ?? vars.value ?? "");
    template = entry.select[sel] ?? entry.other;
  } else if (isPlural(entry)) {
    const n = Number(vars.count ?? vars.n ?? 0);
    template = pickPlural(n, entry, locale);
  } else {
    template = String(entry);
  }

  let escaped = 0;
  const text = template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const raw = String(vars[name] ?? "");
    const e = escapeHtml(raw);
    escaped += e.escaped;
    return e.text;
  });
  return { text, escaped };
}

/** Unsafe concat for comparison demos. */
export function unsafeConcat(parts: string[]): string {
  return parts.join("");
}

export const PLURAL_LOCALES = ["en", "fr", "pl", "ru", "ar"] as const;

const slavicTeensForgotten = (n: number) => (n === 1 ? "one" : n % 10 >= 2 && n % 10 <= 4 ? "few" : "many");
const pickPluralRule = (n: number, l: string) => {
  if (!l.startsWith("pl")) return n === 1 ? "one" : "other";
  if (n === 1) return "one";
  const t = n % 100;
  return n % 10 >= 2 && n % 10 <= 4 && !(t >= 12 && t <= 14) ? "few" : "many";
};

export const PLURAL_PICKERS: { how: string; pick: (n: number, locale: string) => string }[] = [
  { how: "n === 1 ? one : other, in every locale", pick: (n) => (n === 1 ? "one" : "other") },
  { how: "hand-written few/many for pl and ru, teens forgotten", pick: (n, l) => (l === "pl" || l === "ru" ? slavicTeensForgotten(n) : n === 1 ? "one" : "other") },
  { how: "this chapter's pickPlural: Polish rule, English elsewhere", pick: pickPluralRule },
  { how: "Intl.PluralRules", pick: (n, l) => new Intl.PluralRules(l).select(n) },
];

// Assumes the catalog holds the right text for every CLDR category, so a wrong category means wrong words.
export function wrongPlurals(pick: (n: number, locale: string) => string, upTo = 100): number[] {
  return PLURAL_LOCALES.map((l) => {
    const truth = new Intl.PluralRules(l);
    let wrong = 0;
    for (let n = 0; n <= upTo; n++) if (pick(n, l) !== truth.select(n)) wrong++;
    return wrong;
  });
}
