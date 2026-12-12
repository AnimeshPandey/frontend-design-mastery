import type { Rng } from "../../../lib/rng.js";

export type Path = "site" | "platform" | "screenshot" | "edit";
export const PATHS: Path[] = ["site", "platform", "screenshot", "edit"];
export type Image = { path: Path; platformKeeps: boolean; editorKeeps: boolean; wm: number };

// Where each generated image ends up: 40% seen only on the site, 35% uploaded elsewhere, 15% screenshotted, 10% cropped and edited.
export function images(rng: Rng, n: number): Image[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const path: Path = r < 0.4 ? "site" : r < 0.75 ? "platform" : r < 0.9 ? "screenshot" : "edit";
    return { path, platformKeeps: rng.next() < 0.4, editorKeeps: rng.next() < 0.3, wm: rng.next() };
  });
}

export const WATERMARK_SURVIVES: Record<Path, number> = { site: 1, platform: 0.97, screenshot: 0.9, edit: 0.7 };

export const MARK = [
  { how: "a visible label in the product's own UI", label: true, manifest: "none", watermark: false },
  { how: "C2PA manifest embedded; the CDN drops it when it resizes", label: false, manifest: "stripped", watermark: false },
  { how: "C2PA manifest; the CDN keeps it and signs its own edits", label: false, manifest: "kept", watermark: false },
  { how: "the same, plus an invisible watermark that finds the manifest again", label: false, manifest: "kept", watermark: true },
] as const;
export type Mark = (typeof MARK)[number];

export function recoverable(i: Image, m: Mark) {
  if (m.watermark && i.wm < WATERMARK_SURVIVES[i.path]) return true;
  if (i.path === "site") return m.label || m.manifest === "kept";
  if (m.manifest !== "kept") return false;
  return i.path === "platform" ? i.platformKeeps : i.path === "edit" ? i.editorKeeps : false;
}

export function mark(is: Image[], m: Mark) {
  const by = Object.fromEntries(PATHS.map((p) => [p, { n: 0, ok: 0 }])) as Record<Path, { n: number; ok: number }>;
  for (const i of is) {
    by[i.path].n++;
    if (recoverable(i, m)) by[i.path].ok++;
  }
  const pct = (p: Path) => (by[p].ok / by[p].n) * 100;
  const all = PATHS.reduce((s, p) => s + by[p].ok, 0);
  return { site: pct("site"), platform: pct("platform"), screenshot: pct("screenshot"), edit: pct("edit"), overall: (all / is.length) * 100 };
}

export type Para = { aiChars: number; humanChars: number; pastedAi: boolean; lastBy: "ai" | "human"; docHasAi: boolean };

// 60% of paragraphs start as an AI draft and 70% of those get a human rewrite of 0-100% of the text;
// 30% of human paragraphs get an AI polish of 5-40%; 10% of "typed" paragraphs were pasted from another AI tool.
export function documents(rng: Rng, docs: number, perDoc = 12): Para[] {
  const out: Para[] = [];
  for (let d = 0; d < docs; d++) {
    const ps: Para[] = [];
    for (let i = 0; i < perDoc; i++) {
      const aiDraft = rng.next() < 0.6;
      const edited = rng.next() < (aiDraft ? 0.7 : 0.3);
      const f = rng.next();
      const pasted = rng.next() < 0.1;
      if (aiDraft) {
        const human = edited ? Math.round(600 * f) : 0;
        ps.push({ aiChars: 600 - human, humanChars: human, pastedAi: false, lastBy: edited ? "human" : "ai", docHasAi: false });
      } else {
        const ai = edited ? Math.round(600 * (0.05 + 0.35 * f)) : 0;
        ps.push({ aiChars: ai, humanChars: 600 - ai, pastedAi: pasted, lastBy: edited ? "ai" : "human", docHasAi: false });
      }
    }
    const hasAi = ps.some((p) => p.aiChars > 0);
    for (const p of ps) out.push({ ...p, docHasAi: hasAi });
  }
  return out;
}

export const truth = (p: Para) => p.pastedAi || p.aiChars / (p.aiChars + p.humanChars) >= 0.5;

export const LABEL = [
  { how: "label the whole document if AI touched any of it", rule: (p: Para) => p.docHasAi },
  { how: "label each paragraph by who edited it last", rule: (p: Para) => p.lastBy === "ai" },
  { how: "label each paragraph by its share of AI characters, tracked through edits", rule: (p: Para) => p.aiChars / (p.aiChars + p.humanChars) >= 0.5 },
] as const;
export type Label = (typeof LABEL)[number];

export function label(ps: Para[], l: Label) {
  let over = 0;
  let under = 0;
  let pasted = 0;
  for (const p of ps) {
    const shown = l.rule(p);
    const real = truth(p);
    if (shown && !real) over++;
    if (!shown && real) {
      under++;
      if (p.pastedAi) pasted++;
    }
  }
  const per1000 = (x: number) => (x / ps.length) * 1_000;
  return { over: per1000(over), under: per1000(under), pasted: per1000(pasted) };
}

export type Upload = { manifest: "none" | "valid" | "untrusted" | "altered" | "copied"; ai: boolean; claimsAi: boolean };

// 25% of uploads carry a manifest: 90% valid, 4% from an unlisted signer, 3% altered after signing,
// 3% copied from a camera photo onto an AI image. 10% of uploads without one are AI images.
export function uploads(rng: Rng, n: number): Upload[] {
  return Array.from({ length: n }, () => {
    const has = rng.next() < 0.25;
    const r = rng.next();
    const s = rng.next();
    if (!has) return { manifest: "none", ai: s < 0.1, claimsAi: false };
    if (r < 0.9) return { manifest: "valid", ai: s < 0.3, claimsAi: s < 0.3 };
    if (r < 0.94) return { manifest: "untrusted", ai: s < 0.5, claimsAi: false };
    if (r < 0.97) return { manifest: "altered", ai: s < 0.5, claimsAi: false };
    return { manifest: "copied", ai: true, claimsAi: false };
  });
}

export const SHOW = [
  { how: "badge any manifest; say 'not AI' unless one claims AI", validate: false, trust: false, unknown: false },
  { how: "check the signature and that the manifest matches the file", validate: true, trust: false, unknown: false },
  { how: "also check the signer against a trust list", validate: true, trust: true, unknown: false },
  { how: "also show missing or failed credentials as 'unknown'", validate: true, trust: true, unknown: true },
] as const;
export type Show = (typeof SHOW)[number];

export function show(us: Upload[], s: Show) {
  let badgedBroken = 0;
  let badgedUntrusted = 0;
  let aiAsNotAi = 0;
  for (const u of us) {
    const broken = u.manifest === "altered" || u.manifest === "copied";
    const badged = u.manifest !== "none" && !(s.validate && broken) && !(s.trust && u.manifest === "untrusted");
    if (badged && broken) badgedBroken++;
    if (badged && u.manifest === "untrusted") badgedUntrusted++;
    const saysNotAi = badged ? !u.claimsAi : !s.unknown;
    if (u.ai && saysNotAi) aiAsNotAi++;
  }
  return { badgedBroken, badgedUntrusted, aiAsNotAi };
}

type By = "ai" | "human";

export function createAttributedText() {
  let spans: { by: By; text: string }[] = [];
  const length = () => spans.reduce((n, s) => n + s.text.length, 0);
  const chars = () => spans.flatMap((s) => [...s.text].map((c) => ({ c, by: s.by })));
  // ponytail: rebuilds spans per edit, O(n); use a rope or tree for long documents.
  const rebuild = (cs: { c: string; by: By }[]) => {
    spans = [];
    for (const { c, by } of cs) {
      const last = spans[spans.length - 1];
      if (last && last.by === by) last.text += c;
      else spans.push({ by, text: c });
    }
  };
  return {
    length,
    insert(at: number, text: string, by: By) {
      if (by !== "ai" && by !== "human") throw new RangeError(`unknown author: ${String(by)}`);
      if (!Number.isInteger(at) || at < 0 || at > length()) throw new RangeError("position outside the text");
      const cs = chars();
      cs.splice(at, 0, ...[...text].map((c) => ({ c, by })));
      rebuild(cs);
    },
    remove(at: number, n: number) {
      if (!Number.isInteger(at) || !Number.isInteger(n) || at < 0 || n < 0 || at + n > length()) throw new RangeError("range outside the text");
      const cs = chars();
      cs.splice(at, n);
      rebuild(cs);
    },
    spans: () => spans.map((s) => ({ ...s })),
    paragraphs() {
      const out: { text: string; aiShare: number; label: string }[] = [];
      let text = "";
      let ai = 0;
      const flush = () => {
        const share = text.length === 0 ? 0 : Math.round((ai / text.length) * 100) / 100;
        out.push({ text, aiShare: share, label: share >= 0.5 ? "AI-generated" : share > 0 ? "AI-assisted" : "" });
        text = "";
        ai = 0;
      };
      const cs = chars();
      for (let i = 0; i < cs.length; i++) {
        if (cs[i]!.c === "\n" && cs[i + 1]?.c === "\n") {
          flush();
          i++;
          continue;
        }
        text += cs[i]!.c;
        if (cs[i]!.by === "ai") ai++;
      }
      flush();
      return out;
    },
  };
}

const SOURCE = "http://cv.iptc.org/newscodes/digitalsourcetype/";
const LABELS: Record<string, string> = {
  trainedAlgorithmicMedia: "Created with AI",
  compositeWithTrainedAlgorithmicMedia: "Edited with AI",
  compositeSynthetic: "Edited with AI",
  digitalCapture: "Captured with a camera",
  computationalCapture: "Captured with a camera",
};

export function credentialBadge(
  asset: { hash: string; manifest?: { signer: string; signatureValid: boolean; boundHash: string; digitalSourceType?: string } },
  trust: Set<string>,
) {
  const m = asset.manifest;
  if (!m) return { status: "none", label: "No content credentials" };
  if (!m.signatureValid || m.boundHash !== asset.hash) return { status: "invalid", label: "Content credentials do not match this file" };
  if (!trust.has(m.signer)) return { status: "untrusted", signer: m.signer, label: "Signed by an issuer we do not recognize" };
  const t = m.digitalSourceType?.startsWith(SOURCE) ? m.digitalSourceType.slice(SOURCE.length) : "";
  return { status: "verified", signer: m.signer, label: (Object.hasOwn(LABELS, t) && LABELS[t]) || "Source not stated" };
}
