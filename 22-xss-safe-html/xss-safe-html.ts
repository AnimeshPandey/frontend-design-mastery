/**
 * Safe vs unsafe HTML sinks — count executions of attacker-controlled strings.
 */

export type RenderSinks = {
  innerHTMLCalls: number;
  textContentCalls: number;
  executedScripts: number;
};

export type DomModel = {
  readonly sinks: RenderSinks;
  readonly text: string;
  renderText(value: string): void;
  renderTrustedHtml(html: string): void;
  /** Unsafe path — models assigning to innerHTML */
  renderUnsafeHtml(html: string): void;
};

const SCRIPT_RE = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
const ON_ATTR_RE = /\son\w+\s*=/i;
const JS_URL_RE = /javascript:/i;

function countPayloads(html: string): number {
  let n = 0;
  const scripts = html.match(SCRIPT_RE);
  if (scripts) n += scripts.length;
  if (ON_ATTR_RE.test(html)) n += 1;
  if (JS_URL_RE.test(html)) n += 1;
  return n;
}

export function createDomModel(): DomModel {
  const sinks: RenderSinks = {
    innerHTMLCalls: 0,
    textContentCalls: 0,
    executedScripts: 0,
  };
  let text = "";

  return {
    get sinks() {
      return { ...sinks };
    },
    get text() {
      return text;
    },
    renderText(value: string) {
      sinks.textContentCalls++;
      text = value;
      // textContent never interprets markup
    },
    renderTrustedHtml(html: string) {
      // Trusted path still uses an HTML sink but assumes sanitization upstream.
      sinks.innerHTMLCalls++;
      text = html.replace(SCRIPT_RE, "");
    },
    renderUnsafeHtml(html: string) {
      sinks.innerHTMLCalls++;
      sinks.executedScripts += countPayloads(html);
      text = html;
    },
  };
}

export const PAYLOADS = [
  `<img src=x onerror=alert(1)>`,
  `" onmouseover="alert(1)`,
  `x onmouseover=alert(1)`,
  `javascript:alert(1)`,
  `</script><script>alert(1)</script>`,
  `"; alert(1); //`,
];

export type Context = "text" | "attr" | "unquoted" | "href" | "script";

const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// True when the value, placed in that context, starts markup, leaves its attribute or string, or runs as a URL.
export const CONTEXTS: { name: Context; where: string; breaks: (out: string) => boolean }[] = [
  { name: "text", where: "<p>VALUE</p>", breaks: (o) => /<[a-z/!?]/i.test(o) },
  { name: "attr", where: '<a title="VALUE">', breaks: (o) => o.includes('"') },
  { name: "unquoted", where: "<a title=VALUE>", breaks: (o) => /[\s>]/.test(o) },
  { name: "href", where: '<a href="VALUE">', breaks: (o) => o.includes('"') || /^\s*javascript:/i.test(decodeEntities(o)) },
  { name: "script", where: '<script>var q = "VALUE";</script>', breaks: (o) => /<\/script/i.test(o) || /(^|[^\\])"/.test(o) },
];

const html = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function encodeFor(s: string, c: Context): string {
  if (c === "unquoted") return s.replace(/[^a-z0-9]/gi, (ch) => `&#x${ch.charCodeAt(0).toString(16)};`);
  if (c === "script") return JSON.stringify(s).slice(1, -1).replace(/</g, "\\u003c");
  if (c === "href" && /^\s*[a-z][a-z0-9+.-]*:/i.test(s) && !/^\s*(https?|mailto):/i.test(s)) return "about:blank";
  return html(s);
}

export const ESCAPERS: { how: string; esc: (s: string, c: Context) => string }[] = [
  { how: "no escaping", esc: (s) => s },
  { how: "escape < > & only", esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") },
  { how: "full HTML escaping everywhere", esc: (s) => html(s) },
  { how: "an encoder for each context", esc: encodeFor },
];

export function breakouts(esc: (s: string, c: Context) => string): number[] {
  return CONTEXTS.map((c) => PAYLOADS.filter((p) => c.breaks(esc(p, c.name))).length);
}

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const SAFE_DATA = /^data:image\/(png|jpeg|gif|webp);/i;

export function sanitizeUrl(raw: string): string | null {
  const url = raw.trim();
  const probe = url.replace(/[\u0000-\u0020]/g, "");
  if (SAFE_DATA.test(probe)) return url;
  let parsed: URL;
  try {
    parsed = new URL(probe, "https://relative.invalid/");
  } catch {
    return null;
  }
  return SAFE_PROTOCOLS.has(parsed.protocol) ? url : null;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function renderMarkdownSafe(markdown: string): string {
  return escapeHtml(markdown)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, href: string) => {
      const safe = sanitizeUrl(href.replace(/&amp;/g, "&"));
      return safe ? `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">${text}</a>` : text;
    });
}
