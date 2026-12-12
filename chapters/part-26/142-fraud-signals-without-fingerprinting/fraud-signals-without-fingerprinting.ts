import type { Rng } from "../../../lib/rng.js";

export type Session = {
  fraud: boolean;
  amount: number;
  reused: boolean;
  risky: boolean;
  token: boolean;
  eu: boolean;
  consents: boolean;
  passesStepUp: boolean;
};

// Antidetect browsers give 60% of fraudsters a fresh fingerprint; families and identical phones share one.
export function sessions(rng: Rng, good: number, fraud: number): Session[] {
  const make = (isFraud: boolean): Session => {
    const antidetect = isFraud && rng.next() < 0.6;
    return {
      fraud: isFraud,
      amount: Math.round(20 + -Math.log(1 - rng.next()) * 100),
      reused: isFraud ? !antidetect && rng.next() < 0.8 : rng.next() < 0.03,
      risky: rng.next() < (isFraud ? 0.7 : 0.05),
      token: rng.next() < (isFraud ? 0.05 : 0.5),
      eu: rng.next() < 0.35,
      consents: rng.next() < (isFraud ? 0.1 : 0.6),
      passesStepUp: rng.next() < (isFraud ? 0.15 : 0.9),
    };
  };
  return [...Array.from({ length: good }, () => make(false)), ...Array.from({ length: fraud }, () => make(true))];
}

export const SIGNALS = [
  { how: "a device fingerprint, blocking devices seen on other accounts", id: "fingerprint" },
  { how: "first-party account, payment and velocity signals", id: "first-party" },
  { how: "plus a Private State Token from a trusted issuer", id: "token" },
  { how: "plus a step-up instead of a block for flagged sessions", id: "step-up" },
] as const;
export type Signal = (typeof SIGNALS)[number];

export function flagged(s: Session, id: string) {
  if (id === "fingerprint") return s.reused;
  if (id === "first-party") return s.risky;
  return s.risky && !s.token;
}

function decide(s: Session, flag: boolean, stepUp: boolean) {
  if (!flag) return { through: true, challenged: false };
  return stepUp ? { through: s.passesStepUp, challenged: true } : { through: false, challenged: false };
}

export function score(ss: Session[], sig: Signal) {
  let lost = 0;
  let blocked = 0;
  let challenged = 0;
  for (const s of ss) {
    const d = decide(s, flagged(s, sig.id), sig.id === "step-up");
    if (s.fraud && d.through) lost += s.amount;
    if (!s.fraud && !d.through) blocked++;
    if (!s.fraud && d.challenged) challenged++;
  }
  return { lost, blocked, challenged };
}

export const CONSENT = [
  { how: "fingerprint everyone, asking no one", id: "silent" },
  { how: "fingerprint in the EU only with consent", id: "consent" },
  { how: "fingerprint with consent, block EU sessions that decline", id: "coerce" },
  { how: "first-party signals, tokens and step-up, no fingerprint", id: "none" },
] as const;
export type Consent = (typeof CONSENT)[number];

// Article 5(3) of the ePrivacy Directive: reading the device needs consent unless strictly necessary.
export function consent(ss: Session[], c: Consent) {
  let lost = 0;
  let blocked = 0;
  let unconsented = 0;
  for (const s of ss) {
    const asked = s.eu && c.id !== "silent";
    const read = !asked || s.consents;
    if (s.eu && !asked && c.id !== "none") unconsented++;
    let through: boolean;
    if (c.id === "none") through = decide(s, flagged(s, "token"), true).through;
    else if (c.id === "coerce" && asked && !s.consents) through = false;
    else through = !(read && s.reused);
    if (s.fraud && through) lost += s.amount;
    if (!s.fraud && !through) blocked++;
  }
  return { lost, blocked, unconsented };
}

export type Charge = { fraud: boolean; ip: number; bin: number; at: number; hour: number; shared: boolean; guest: boolean; token: boolean; passes: boolean };

export const HOURS = 24;
export const ATTACK_BINS = 12;

// A card-testing run from 1,200 proxy IPs and 12 stolen card ranges, mixed into normal checkouts.
export function charges(rng: Rng, legit: number, tests: number): Charge[] {
  const pick = (n: number) => Math.floor(rng.next() * n);
  const when = () => {
    const at = rng.next() * HOURS;
    return { at, hour: Math.floor(at) };
  };
  const out: Charge[] = [];
  for (let i = 0; i < legit; i++) {
    out.push({ fraud: false, ip: 10_000 + pick(40_000), bin: rng.next() < 0.01 ? pick(ATTACK_BINS) : ATTACK_BINS + pick(3_000), ...when(), shared: rng.next() < 0.02, guest: rng.next() < 0.4, token: rng.next() < 0.5, passes: rng.next() < 0.9 });
  }
  for (let i = 0; i < tests; i++) out.push({ fraud: true, ip: pick(1_200), bin: pick(ATTACK_BINS), ...when(), shared: false, guest: true, token: rng.next() < 0.05, passes: false });
  return out.sort((a, b) => a.at - b.at);
}

export const LIMITS = [
  { how: "no limits", id: "none" },
  { how: "5 attempts per IP address an hour", id: "ip" },
  { how: "close a card range to small charges for the hour after 10 declines", id: "bin" },
  { how: "after a decline spike, guest checkout needs a passkey or token", id: "spike" },
] as const;
export type Limit = (typeof LIMITS)[number];

// Shared addresses (carrier NAT, offices) put many honest buyers behind one IP.
export function limit(cs: Charge[], l: Limit) {
  let answered = 0;
  let blocked = 0;
  let challenged = 0;
  const perIp = new Map<string, number>();
  const declines = new Map<string, number>();
  let spikeFrom = Infinity;
  const perHour = new Array<number>(HOURS).fill(0);
  for (const c of cs) {
    let ok = true;
    if (l.id === "ip") {
      const k = `${c.ip}:${c.hour}`;
      const n = (perIp.get(k) ?? 0) + 1;
      perIp.set(k, n);
      ok = n <= 5 && !c.shared;
    } else if (l.id === "bin") {
      ok = (declines.get(`${c.bin}:${c.hour}`) ?? 0) < 10;
    } else if (l.id === "spike" && c.guest && c.hour >= spikeFrom) {
      if (!c.fraud) challenged++;
      ok = c.token || c.passes;
    }
    if (c.fraud) {
      if (ok) answered++;
      const k = `${c.bin}:${c.hour}`;
      declines.set(k, (declines.get(k) ?? 0) + 1);
      perHour[c.hour]!++;
      if (perHour[c.hour]! > 50 && spikeFrom === Infinity) spikeFrom = c.hour + 1;
    } else if (!ok) blocked++;
  }
  return { answered, blocked, challenged };
}

export function slidingLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  let last = -Infinity;
  return {
    hit(key: string, at: number) {
      if (at < last) throw new Error(`time went backwards: ${at} < ${last}`);
      last = at;
      const recent = (hits.get(key) ?? []).filter((t) => t > at - windowMs);
      const ok = recent.length < max;
      if (ok) recent.push(at);
      hits.set(key, recent);
      return ok;
    },
  };
}

export function riskAction(signals: Record<string, boolean>, weights: Record<string, number>, bands: { stepUp: number; block: number }) {
  let total = 0;
  const reasons: string[] = [];
  for (const [name, present] of Object.entries(signals)) {
    if (!(name in weights)) throw new Error(`unknown signal ${name}`);
    if (!present) continue;
    total += weights[name]!;
    if (weights[name]! > 0) reasons.push(name);
  }
  reasons.sort((a, b) => weights[b]! - weights[a]! || (a < b ? -1 : a > b ? 1 : 0));
  const action = total >= bands.block ? "block" : total >= bands.stepUp ? "step up" : "allow";
  return { score: total, action, reasons };
}
