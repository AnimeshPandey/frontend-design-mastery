import type { Rng } from "../../../lib/rng.js";

export type Session = { builtin: "none" | "downloadable" | "available"; webgpu: boolean; metered: boolean; mbps: number; uses: number; useAt: number; minutes: number };

// 30% of sessions meet the built-in model's requirements, 40% of those already have it; 70% have WebGPU; 25% use the feature.
export function sessions(rng: Rng, n: number): Session[] {
  return Array.from({ length: n }, () => {
    const capable = rng.next() < 0.3;
    return {
      builtin: capable ? (rng.next() < 0.4 ? "available" : "downloadable") : "none",
      webgpu: capable || rng.next() < 0.57,
      metered: rng.next() < 0.15,
      mbps: rng.int(10, 200),
      uses: rng.next() < 0.25 ? rng.int(1, 10) : 0,
      useAt: rng.int(5, 300),
      minutes: rng.int(1, 60),
    };
  });
}

export const MODEL_GB = 1.5;
export const CLOUD_SECONDS = 1.5;
export const LOCAL_SECONDS = 0.8;
export const CLOUD_COST = 0.002;
export const downloadSeconds = (s: Session, gb = MODEL_GB) => (gb * 8_000) / s.mbps;

export const PATHS = [
  { how: "call the cloud for every request", builtin: false, webgpu: false, cloud: true },
  { how: "the built-in model only", builtin: true, webgpu: false, cloud: false },
  { how: "a WebGPU model downloaded on first use", builtin: false, webgpu: true, cloud: false },
  { how: "the built-in model where it exists, the cloud elsewhere and while it downloads", builtin: true, webgpu: false, cloud: true },
] as const;
export type Path = (typeof PATHS)[number];

export function path(ss: Session[], p: Path) {
  let users = 0;
  let works = 0;
  let requests = 0;
  let cloud = 0;
  const firsts: number[] = [];
  for (const s of ss) {
    if (!s.uses) continue;
    users++;
    requests += s.uses;
    const ready = s.builtin === "available";
    if (p.builtin && s.builtin !== "none") {
      works++;
      if (ready) firsts.push(LOCAL_SECONDS);
      else if (p.cloud) {
        firsts.push(CLOUD_SECONDS);
        const cloudUses = Math.min(s.uses, Math.ceil(downloadSeconds(s) / 30));
        cloud += cloudUses;
      } else firsts.push(downloadSeconds(s) + LOCAL_SECONDS);
    } else if (p.webgpu && s.webgpu && !s.metered) {
      works++;
      firsts.push(downloadSeconds(s) + LOCAL_SECONDS);
    } else if (p.cloud) {
      works++;
      firsts.push(CLOUD_SECONDS);
      cloud += s.uses;
    }
  }
  firsts.sort((a, b) => a - b);
  return { works: works / users, median: firsts[Math.floor(firsts.length / 2)] ?? 0, cost: cloud * CLOUD_COST, leftDevice: cloud / requests };
}

export const DOWNLOAD = [
  { how: "download when the page loads", eager: true, cloudMeanwhile: false, unmeteredOnly: false, resume: false },
  { how: "download on first use and wait", eager: false, cloudMeanwhile: false, unmeteredOnly: false, resume: false },
  { how: "download on first use; the cloud answers meanwhile", eager: false, cloudMeanwhile: true, unmeteredOnly: false, resume: false },
  { how: "the same, only on unmetered connections, resuming partial downloads", eager: false, cloudMeanwhile: true, unmeteredOnly: true, resume: true },
] as const;
export type Download = (typeof DOWNLOAD)[number];

// ponytail: a cut-off download is lost unless resumable; real browsers may keep partial Cache API writes.
export function download(ss: Session[], d: Download) {
  let unused = 0;
  let metered = 0;
  let redone = 0;
  const waits: number[] = [];
  for (const s of ss) {
    if (!s.webgpu) continue;
    if (d.unmeteredOnly && s.metered) {
      if (s.uses) waits.push(CLOUD_SECONDS);
      continue;
    }
    const start = d.eager ? 0 : s.uses ? s.useAt : Infinity;
    if (start === Infinity) continue;
    const need = downloadSeconds(s);
    const left = s.minutes * 60 - start;
    const got = Math.max(0, Math.min(1, left / need)) * MODEL_GB;
    if (!s.uses) unused += got;
    if (s.metered) metered += got;
    if (got < MODEL_GB && !d.resume) redone += got;
    if (s.uses) waits.push(d.cloudMeanwhile ? CLOUD_SECONDS : Math.max(0, start + need - s.useAt) + LOCAL_SECONDS);
  }
  waits.sort((a, b) => a - b);
  const per = 1_000 / ss.length;
  return { unusedGb: unused * per, meteredGb: metered * per, redoneGb: redone * per, medianWait: waits[Math.floor(waits.length / 2)] ?? 0 };
}

export const TASKS = { summarize: [0.88, 0.95, 0.4], translate: [0.9, 0.96, 0.2], classify: [0.92, 0.97, 0.15], reason: [0.45, 0.9, 0.25] } as const;
export type TaskKind = keyof typeof TASKS;
export const LIGHT: TaskKind[] = ["summarize", "translate", "classify"];

export function tasks(rng: Rng, n: number): TaskKind[] {
  return Array.from({ length: n }, () => {
    let r = rng.next();
    for (const [k, v] of Object.entries(TASKS) as [TaskKind, readonly number[]][]) {
      if ((r -= v[2]!) < 0) return k;
    }
    return "reason";
  });
}

export const ROUTE = [
  { how: "on-device for everything", local: "all", escalate: false },
  { how: "the cloud for everything", local: "none", escalate: false },
  { how: "on-device for summaries, translation and labels; the cloud for reasoning", local: "light", escalate: false },
  { how: "the same, sending to the cloud when a local check fails", local: "light", escalate: true },
] as const;
export type Route = (typeof ROUTE)[number];

// A local check (schema, length, language) catches 70% of failed on-device answers.
export function routeTasks(rng: Rng, ts: TaskKind[], r: Route) {
  let pass = 0;
  let cloud = 0;
  const seconds: number[] = [];
  for (const t of ts) {
    const [localOk, cloudOk] = TASKS[t];
    const local = r.local === "all" || (r.local === "light" && LIGHT.includes(t));
    if (!local) {
      cloud++;
      seconds.push(CLOUD_SECONDS);
      if (rng.next() < cloudOk!) pass++;
      continue;
    }
    if (rng.next() < localOk!) {
      pass++;
      seconds.push(LOCAL_SECONDS);
    } else if (r.escalate && rng.next() < 0.7) {
      cloud++;
      seconds.push(LOCAL_SECONDS + CLOUD_SECONDS);
      if (rng.next() < cloudOk!) pass++;
    } else seconds.push(LOCAL_SECONDS);
  }
  seconds.sort((a, b) => a - b);
  return { pass: pass / ts.length, cloudPer1000: (cloud / ts.length) * 1_000, median: seconds[Math.floor(seconds.length / 2)]! };
}

export type DeviceCaps = { builtin?: "unavailable" | "downloadable" | "downloading" | "available"; webgpu: boolean; cached: boolean; freeGb: number; metered: boolean; online: boolean };
export type PathNeed = { onDeviceOnly: boolean; canWait: boolean; builtinFits: boolean; modelGb: number };

export function choosePath(c: DeviceCaps, n: PathNeed): { path: "built-in" | "webgpu" | "cloud" | "none"; download: boolean } {
  if (n.builtinFits && c.builtin === "available") return { path: "built-in", download: false };
  if (n.builtinFits && c.online && n.canWait && (c.builtin === "downloadable" || c.builtin === "downloading")) return { path: "built-in", download: c.builtin === "downloadable" };
  if (c.webgpu && c.cached) return { path: "webgpu", download: false };
  if (c.webgpu && c.online && n.canWait && !c.metered && c.freeGb >= n.modelGb * 1.2) return { path: "webgpu", download: true };
  if (!n.onDeviceOnly && c.online) return { path: "cloud", download: false };
  return { path: "none", download: false };
}

export function downloadPlan(total: number, chunk: number, have: [number, number][], freeBytes: number) {
  if (!(chunk > 0)) throw new RangeError("chunk size must be positive");
  const merged: [number, number][] = [];
  for (const [a, b] of have.map(([a, b]) => [Math.max(0, a), Math.min(total, b)] as [number, number]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  const present = (a: number, b: number) => merged.some(([x, y]) => x <= a && b <= y);
  const ranges: [number, number][] = [];
  for (let a = 0; a < total; a += chunk) {
    const b = Math.min(total, a + chunk);
    if (present(a, b)) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === a) last[1] = b;
    else ranges.push([a, b]);
  }
  const bytes = ranges.reduce((n, [a, b]) => n + b - a, 0);
  if (bytes > freeBytes) throw new RangeError(`need ${bytes} bytes, ${freeBytes} free`);
  return { ranges, headers: ranges.map(([a, b]) => `bytes=${a}-${b - 1}`), bytes };
}
