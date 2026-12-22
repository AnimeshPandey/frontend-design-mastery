export type Coop = "unsafe-none" | "same-origin-allow-popups" | "same-origin";
export type Coep = "unsafe-none" | "require-corp" | "credentialless";
export type Corp = "same-origin" | "same-site" | "cross-origin";

export type Resource = {
  name: string;
  kind: "script" | "img" | "font" | "iframe" | "worker";
  site: "same-origin" | "same-site" | "cross-site";
  mode: "no-cors" | "cors";
  cors: boolean;
  corp?: Corp;
  needsCredentials?: boolean;
  frameCoep?: boolean;
  credentiallessFrame?: boolean;
};

export type Status = "ok" | "blocked" | "loads without cookies";

const corpAllows = (r: Resource) => r.corp === "cross-origin" || (r.corp === "same-site" && r.site === "same-site");

export function load(r: Resource, coep: Coep): Status {
  if (coep === "unsafe-none" || r.site === "same-origin") return "ok";
  if (r.kind === "iframe") return r.credentiallessFrame || (r.frameCoep && corpAllows(r)) ? "ok" : "blocked";
  if (r.mode === "cors") return r.cors ? "ok" : "blocked";
  if (corpAllows(r)) return "ok";
  if (coep === "credentialless") return r.needsCredentials ? "loads without cookies" : "ok";
  return "blocked";
}

export const isolated = (coop: Coop, coep: Coep) => coop === "same-origin" && coep !== "unsafe-none";

export const PAGE: Resource[] = [
  { name: "app bundle", kind: "script", site: "same-origin", mode: "no-cors", cors: false },
  { name: "image CDN (img.example.com)", kind: "img", site: "same-site", mode: "no-cors", cors: false },
  { name: "web font", kind: "font", site: "cross-site", mode: "cors", cors: true },
  { name: "partner product photos", kind: "img", site: "cross-site", mode: "no-cors", cors: false, corp: "cross-origin" },
  { name: "analytics script", kind: "script", site: "cross-site", mode: "no-cors", cors: false },
  { name: "user avatars (uploads CDN)", kind: "img", site: "cross-site", mode: "no-cors", cors: false },
  { name: "video player iframe", kind: "iframe", site: "cross-site", mode: "no-cors", cors: false },
  { name: "payment iframe", kind: "iframe", site: "cross-site", mode: "no-cors", cors: false, frameCoep: true, corp: "cross-origin" },
  { name: "image-filter worker (wasm)", kind: "worker", site: "same-origin", mode: "no-cors", cors: false },
];

export const FIXES: Record<string, { fix: string; apply: (r: Resource) => Resource }> = {
  "image CDN (img.example.com)": { fix: "send Cross-Origin-Resource-Policy: same-site", apply: (r) => ({ ...r, corp: "same-site" }) },
  "analytics script": { fix: "load with crossorigin; the vendor already sends CORS headers", apply: (r) => ({ ...r, mode: "cors", cors: true }) },
  "user avatars (uploads CDN)": { fix: "send Cross-Origin-Resource-Policy: cross-origin", apply: (r) => ({ ...r, corp: "cross-origin" }) },
  "video player iframe": { fix: "add the credentialless attribute to the iframe", apply: (r) => ({ ...r, credentiallessFrame: true }) },
};

export const fixed = (page: Resource[]) => page.map((r) => FIXES[r.name]?.apply(r) ?? r);

export type Flow = { name: string; usesOpener: boolean };
export const FLOWS: Flow[] = [
  { name: "sign-in popup posts the result to window.opener", usesOpener: true },
  { name: "payment popup posts the result to window.opener", usesOpener: true },
];

export const brokenFlows = (coop: Coop, flows: Flow[]) => (coop === "same-origin" ? flows.filter((f) => f.usesOpener).length : 0);

export function filterTime(isolatedPage: boolean, threads = 8, singleThreadMs = 800, syncMs = 15) {
  return isolatedPage ? Math.round(singleThreadMs / threads + syncMs) : singleThreadMs;
}

export function evaluateHeaders(headers: Record<string, string>) {
  const get = (name: string) => {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key === undefined ? "" : headers[key]!.split(";")[0]!.trim();
  };
  const coopRaw = get("cross-origin-opener-policy");
  const coepRaw = get("cross-origin-embedder-policy");
  const coop: Coop = (["same-origin", "same-origin-allow-popups"] as const).find((v) => v === coopRaw) ?? "unsafe-none";
  const coep: Coep = (["require-corp", "credentialless"] as const).find((v) => v === coepRaw) ?? "unsafe-none";
  return { coop, coep, isolated: isolated(coop, coep) };
}

export function planIsolation(page: Resource[]) {
  const fixFor = (r: Resource, status: Status) => {
    if (r.kind === "iframe") return "add the credentialless attribute to the iframe";
    if (r.mode === "cors") return "send CORS headers";
    if (status === "loads without cookies") return "send Cross-Origin-Resource-Policy: cross-origin";
    return `send Cross-Origin-Resource-Policy: ${r.site === "same-site" ? "same-site" : "cross-origin"}`;
  };
  const plans = (["require-corp", "credentialless"] as const).map((coep) => ({
    coep,
    blockers: page.flatMap((r) => {
      const status = load(r, coep);
      return status === "ok" ? [] : [{ name: r.name, fix: fixFor(r, status) }];
    }),
  }));
  return plans[1]!.blockers.length < plans[0]!.blockers.length ? plans[1]! : plans[0]!;
}


export const ENGINES = [
  { name: "Chromium", coepCredentialless: true, iframeCredentialless: true },
  { name: "Firefox", coepCredentialless: true, iframeCredentialless: false },
  { name: "Safari", coepCredentialless: false, iframeCredentialless: false },
] as const;
export type Engine = (typeof ENGINES)[number];

export const PORTABLE_FIXES: typeof FIXES = {
  ...FIXES,
  "video player iframe": { fix: "the vendor serves the player with COEP require-corp and CORP cross-origin", apply: (r) => ({ ...r, frameCoep: true, corp: "cross-origin" }) },
};

const FIX_SETS: Record<"none" | "chapter" | "portable", typeof FIXES> = { none: {}, chapter: FIXES, portable: PORTABLE_FIXES };

export const ENGINE_PLANS = [
  { how: "require-corp, no fixes", coep: "require-corp", fixes: "none" },
  { how: "credentialless, no fixes", coep: "credentialless", fixes: "none" },
  { how: "require-corp, the fixes above", coep: "require-corp", fixes: "chapter" },
  { how: "credentialless, the fixes above", coep: "credentialless", fixes: "chapter" },
  { how: "require-corp, the fixes above, video vendor sends COEP and CORP", coep: "require-corp", fixes: "portable" },
] as const;
export type EnginePlan = (typeof ENGINE_PLANS)[number];

// An engine without credentialless keeps COEP unsafe-none and ignores the attribute.
export function inEngine(page: Resource[], coep: Coep, e: Engine) {
  const enforced: Coep = coep === "credentialless" && !e.coepCredentialless ? "unsafe-none" : coep;
  const iso = isolated("same-origin", enforced);
  const blocked = page.filter((r) => load({ ...r, credentiallessFrame: !!r.credentiallessFrame && e.iframeCredentialless }, enforced) === "blocked").length;
  return { isolated: iso, blocked, ms: filterTime(iso) };
}

export function acrossEngines(page: Resource[], p: EnginePlan) {
  const fixes = FIX_SETS[p.fixes];
  const applied = page.map((r) => fixes[r.name]?.apply(r) ?? r);
  const engines = ENGINES.map((e) => ({ engine: e.name, ...inEngine(applied, p.coep, e) }));
  return { engines, ready: engines.filter((x) => x.isolated && x.blocked === 0).length };
}
