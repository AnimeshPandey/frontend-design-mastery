import type { Rng } from "../../../lib/rng.js";

export type Malicious = { kind: "html" | "svg" | "sniff"; goal: "app" | "files"; missed: boolean };

// sniff: HTML content uploaded with an image name and a text/html type; missed: reached through a route without the headers
export function malicious(rng: Rng, n: number): Malicious[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return {
      kind: r < 0.45 ? "html" : r < 0.8 ? "svg" : "sniff",
      goal: rng.next() < 0.6 ? "app" : "files",
      missed: rng.next() < 0.05,
    };
  });
}

export const SERVING = [
  { how: "app origin, Content-Type from the upload", origin: "app", types: "upload", htmlInline: true, sandbox: false },
  { how: "app origin, type from the extension, nosniff, HTML as a download", origin: "app", types: "extension", htmlInline: false, sandbox: false },
  { how: "app origin, plus CSP sandbox on every file route", origin: "app", types: "extension", htmlInline: false, sandbox: true },
  { how: "a subdomain of the app's site, type from the extension, nosniff", origin: "same-site", types: "extension", htmlInline: true, sandbox: false },
  { how: "a separate domain, one shared origin", origin: "shared", types: "extension", htmlInline: true, sandbox: false },
  { how: "a separate domain, one origin per file, plus CSP sandbox", origin: "per-file", types: "extension", htmlInline: true, sandbox: true },
] as const;
export type Serving = (typeof SERVING)[number];

export function runs(m: Malicious, s: Serving) {
  if (s.sandbox && !m.missed) return false;
  if (s.types === "upload" || m.missed) return true;
  if (m.kind === "sniff") return false;
  return m.kind === "svg" || s.htmlInline;
}

export function serving(ms: Malicious[], s: Serving, legitHtml: number) {
  let app = 0;
  let sameSite = 0;
  let files = 0;
  for (const m of ms) {
    if (!runs(m, s)) continue;
    if (s.origin === "app") app++;
    else if (s.origin === "same-site" && m.goal === "app") sameSite++;
    else if ((s.origin === "same-site" || s.origin === "shared") && m.goal === "files") files++;
  }
  return { app, sameSite, files, brokenPreviews: s.htmlInline ? 0 : legitHtml };
}

export type Upload = { kind: "photo" | "pdf" | "heic-named-jpg" | "disguised" | "polyglot"; gps: boolean; rotated: boolean; survives: boolean };

// rotated: the camera stored the picture sideways and an EXIF flag says how to turn it
export function uploads(rng: Rng, n: number): Upload[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const kind = r < 0.8 ? "photo" : r < 0.81 ? "heic-named-jpg" : r < 0.997 ? "pdf" : r < 0.999 ? "disguised" : "polyglot";
    const photo = kind === "photo" || kind === "heic-named-jpg";
    return { kind, gps: photo && rng.next() < 0.3, rotated: photo && rng.next() < 0.25, survives: rng.next() < 0.05 };
  });
}

export const CHECKS = [
  { how: "trust the extension", signature: false, reencode: false, orient: false },
  { how: "check the file signature matches the extension", signature: true, reencode: false, orient: false },
  { how: "decode and re-encode images, dropping all metadata", signature: true, reencode: true, orient: false },
  { how: "re-encode after applying the orientation flag, then drop metadata", signature: true, reencode: true, orient: true },
] as const;
export type Check = (typeof CHECKS)[number];

export function check(us: Upload[], c: Check) {
  let accepted = 0;
  let gps = 0;
  let rejected = 0;
  let sideways = 0;
  for (const u of us) {
    if (u.kind === "disguised") {
      if (!c.signature) accepted++;
      continue;
    }
    if (u.kind === "polyglot") {
      if (!c.reencode || u.survives) accepted++;
      continue;
    }
    if (u.kind === "pdf") continue;
    if (u.kind === "heic-named-jpg" && c.signature && !c.reencode) {
      rejected++;
      continue;
    }
    if (u.gps && !c.reencode) gps++;
    if (u.rotated && c.reencode && !c.orient) sideways++;
  }
  return { accepted, gps, rejected, sideways };
}

export type View = { tracker: boolean; dynamic: boolean; clicks: boolean };

export function views(rng: Rng, n: number): View[] {
  return Array.from({ length: n }, () => ({ tracker: rng.next() < 0.02, dynamic: rng.next() < 0.05, clicks: rng.next() < 0.3 }));
}

export const REMOTE = [
  { how: "load remote images directly", mode: "direct" },
  { how: "proxy each image when it is viewed", mode: "proxy" },
  { how: "fetch and store each image when the content is posted", mode: "prefetch" },
  { how: "hide remote images until the viewer clicks, then proxy", mode: "click" },
] as const;
export type Remote = (typeof REMOTE)[number];

export function remote(vs: View[], r: Remote) {
  let ips = 0;
  let opens = 0;
  let stale = 0;
  for (const v of vs) {
    if (r.mode === "direct") ips++;
    const fetched = r.mode === "direct" || r.mode === "proxy" || (r.mode === "click" && v.clicks);
    if (v.tracker && fetched) opens++;
    if (r.mode === "prefetch" && v.dynamic) stale++;
    if (r.mode === "click" && !v.clicks) stale++;
  }
  return { ips, opens, stale };
}
