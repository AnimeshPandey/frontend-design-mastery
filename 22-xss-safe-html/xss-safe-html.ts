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
