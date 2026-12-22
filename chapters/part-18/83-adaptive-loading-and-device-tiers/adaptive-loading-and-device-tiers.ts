import type { Rng } from "../../../lib/rng.js";

export const TIERS = [
  { name: "high", share: 0.25, memoryGB: 8, cores: 8, speed: 1, hintless: 0.6 },
  { name: "mid", share: 0.35, memoryGB: 4, cores: 8, speed: 0.45, hintless: 0.3 },
  { name: "low", share: 0.3, memoryGB: 2, cores: 8, speed: 0.2, hintless: 0.15 },
  { name: "very low", share: 0.1, memoryGB: 1, cores: 4, speed: 0.1, hintless: 0.1 },
];
export const NETS = [
  { type: "4g", share: 0.7, kbPerMs: 1.25, rttMs: 60 },
  { type: "3g", share: 0.25, kbPerMs: 0.19, rttMs: 300 },
  { type: "2g", share: 0.05, kbPerMs: 0.03, rttMs: 1_400 },
];
export const VARIANTS = {
  full: { kb: 2_520, jsKB: 1_320, memoryMB: 900 },
  lite: { kb: 320, jsKB: 120, memoryMB: 150 },
};
export const JS_MS_PER_KB = 0.4;

export type Visitor = { tier: (typeof TIERS)[number]; net: (typeof NETS)[number]; hints: boolean; saveData: boolean };

const weighted = <T extends { share: number }>(rng: Rng, xs: T[]): T => {
  let x = rng.next();
  for (const v of xs) if ((x -= v.share) < 0) return v;
  return xs[xs.length - 1]!;
};

export function visitors(rng: Rng, n: number): Visitor[] {
  return Array.from({ length: n }, () => {
    const tier = weighted(rng, TIERS);
    const net = weighted(rng, NETS);
    const hints = rng.next() >= tier.hintless;
    return { tier, net, hints, saveData: hints && rng.next() < 0.08 };
  });
}

export const loadMs = (v: Visitor, variant: keyof typeof VARIANTS) =>
  3 * v.net.rttMs + VARIANTS[variant].kb / v.net.kbPerMs + (VARIANTS[variant].jsKB * JS_MS_PER_KB) / v.tier.speed;

export const killed = (v: Visitor, variant: keyof typeof VARIANTS) => VARIANTS[variant].memoryMB > v.tier.memoryGB * 512;

export const deviceCanUpgrade = (v: Visitor) => !v.saveData && (VARIANTS.lite.jsKB * JS_MS_PER_KB) / v.tier.speed < 150;
export const netCanUpgrade = (net: Visitor["net"]) => net.kbPerMs >= 0.5;

export type Strategy =
  | "full page for everyone"
  | "lite page for everyone"
  | "client hints; no hints means full"
  | "client hints; no hints means lite"
  | "lite first, upgrade after measuring";

export function decide(v: Visitor, s: Strategy): { first: "full" | "lite"; upgrade: boolean } {
  const liteByHints = v.saveData || v.tier.memoryGB <= 2 || v.net.type !== "4g";
  switch (s) {
    case "full page for everyone":
      return { first: "full", upgrade: false };
    case "lite page for everyone":
      return { first: "lite", upgrade: false };
    case "client hints; no hints means full":
      return { first: v.hints && liteByHints ? "lite" : "full", upgrade: false };
    case "client hints; no hints means lite":
      return { first: v.hints && !liteByHints ? "full" : "lite", upgrade: false };
    case "lite first, upgrade after measuring":
      return { first: "lite", upgrade: deviceCanUpgrade(v) && netCanUpgrade(v.net) };
  }
}

const p75 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.75)] ?? 0;
const transferKB = (d: ReturnType<typeof decide>) => (d.upgrade ? VARIANTS.lite.kb + VARIANTS.full.kb - 120 : VARIANTS[d.first].kb);

export function evaluate(vs: Visitor[], s: Strategy) {
  const loads: number[] = [];
  const lowLoads: number[] = [];
  let kills = 0;
  let rich = 0;
  let kb = 0;
  for (const v of vs) {
    const d = decide(v, s);
    const ms = loadMs(v, d.first);
    loads.push(ms);
    if (v.tier.speed <= 0.2) lowLoads.push(ms);
    const final = d.upgrade ? "full" : d.first;
    if (killed(v, final)) kills++;
    if (final === "full") rich++;
    kb += transferKB(d);
  }
  return { p75Ms: p75(loads), p75LowMs: p75(lowLoads), kills, richShare: rich / vs.length, meanKB: kb / vs.length };
}

export function chooseVariant(headers: Record<string, string>) {
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim().toLowerCase()]));
  const vary = "Save-Data, Device-Memory, Sec-CH-Device-Memory, ECT";
  const memory = Number(h["sec-ch-device-memory"] ?? h["device-memory"]);
  if (h["save-data"] === "on") return { variant: "lite" as const, reason: "save-data", vary };
  if (Number.isFinite(memory) && memory <= 2) return { variant: "lite" as const, reason: "device-memory", vary };
  if (["slow-2g", "2g", "3g"].includes(h["ect"] ?? "")) return { variant: "lite" as const, reason: "network", vary };
  return { variant: "full" as const, reason: "default", vary };
}

export function createQualityGovernor(o: { levels: string[]; start: string; dropAfter: number; raiseAfter: number; jankMs: number }) {
  let level = o.levels.indexOf(o.start);
  let need = o.raiseAfter;
  let jank = 0;
  let smooth = 0;
  return {
    frame(ms: number) {
      if (ms > o.jankMs) {
        smooth = 0;
        if (++jank >= o.dropAfter) {
          jank = 0;
          if (level > 0) {
            level--;
            need *= 2;
          }
        }
      } else {
        jank = 0;
        if (++smooth >= need) {
          smooth = 0;
          if (level < o.levels.length - 1) level++;
        }
      }
      return o.levels[level]!;
    },
    level: () => o.levels[level]!,
  };
}


export const VISITS = 5;

export const REVISITS = [
  { how: "measure on every visit", keep: "nothing" },
  { how: "keep the first visit's verdict in a cookie", keep: "verdict" },
  { how: "keep the device verdict, read the network from ECT", keep: "device" },
] as const;
export type Revisit = (typeof REVISITS)[number];

export const laterNets = (rng: Rng, vs: Visitor[], visits = VISITS) =>
  vs.map((v) => [v.net, ...Array.from({ length: visits - 1 }, () => weighted(rng, NETS))]);

function revisit(v: Visitor, nets: Visitor["net"][], i: number, r: Revisit): ReturnType<typeof decide> {
  const net = nets[i]!;
  const measure = i === 0 || r.keep === "nothing" || (r.keep === "device" && !v.hints && deviceCanUpgrade(v));
  if (measure) return { first: "lite", upgrade: deviceCanUpgrade(v) && netCanUpgrade(net) };
  const fast = netCanUpgrade(r.keep === "verdict" ? nets[0]! : net);
  return { first: deviceCanUpgrade(v) && fast ? "full" : "lite", upgrade: false };
}

export function revisitRun(vs: Visitor[], nets: Visitor["net"][][], r: Revisit) {
  const loads = { fast: [] as number[], slow: [] as number[] };
  let visits = 0;
  let rich = 0;
  let fullOnSlow = 0;
  let missed = 0;
  let kb = 0;
  vs.forEach((v, n) =>
    nets[n]!.forEach((net, i) => {
      const d = revisit(v, nets[n]!, i, r);
      const final = d.upgrade ? "full" : d.first;
      const fast = netCanUpgrade(net);
      visits++;
      if (final === "full") rich++;
      if (d.first === "full" && !fast) fullOnSlow++;
      if (final === "lite" && fast && deviceCanUpgrade(v)) missed++;
      loads[fast ? "fast" : "slow"].push(loadMs({ ...v, net }, d.first));
      kb += transferKB(d);
    }),
  );
  const ms = (xs: number[]) => Math.round(p75(xs));
  return { richShare: rich / visits, fullOnSlow, missed, p75FastMs: ms(loads.fast), p75SlowMs: ms(loads.slow), meanKB: kb / visits };
}
