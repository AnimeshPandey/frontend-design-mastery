import type { Rng } from "../../../lib/rng.js";

export type Mode = "form-level" | "field-subscriptions";

export function createFormStore(names: string[], mode: Mode) {
  const values = new Map(names.map((n) => [n, ""]));
  const renders = new Map(names.map((n) => [n, 0]));
  const listeners = new Map<string, Set<string>>();
  const all = new Set<string>();
  for (const n of names) {
    if (mode === "form-level") all.add(n);
    else listeners.set(n, new Set([n]));
  }
  const render = (field: string) => renders.set(field, renders.get(field)! + 1);
  return {
    value: (name: string) => values.get(name)!,
    totalRenders: () => [...renders.values()].reduce((a, b) => a + b, 0),
    setValue(name: string, v: string) {
      values.set(name, v);
      for (const f of all) render(f);
      for (const f of listeners.get(name) ?? []) render(f);
    },
  };
}

export type Guard = "none" | "latest";
export type Validation = { value: string; available: boolean };

/** One field typed at 50 ms intervals; each check resolves after a seeded latency. */
export function typeAndValidate(rng: Rng, text: string, guard: Guard, debounceMs = 0) {
  const keystrokes = [...text].map((_, i) => ({ at: i * 50, value: text.slice(0, i + 1) }));
  const fired = keystrokes
    .map((k, i) => ({ ...k, key: i }))
    .filter((k) => debounceMs === 0 || k.key === keystrokes.length - 1 || keystrokes[k.key + 1]!.at - k.at >= debounceMs);
  const events = [
    ...keystrokes.map((k, i) => ({ at: k.at, response: false, value: k.value, key: i })),
    ...fired.map((k) => ({ at: k.at + debounceMs + rng.int(10, 400), response: true, value: k.value, key: k.key })),
  ].sort((a, b) => a.at - b.at || Number(a.response) - Number(b.response));
  let current = { value: "", key: -1 };
  let shown: Validation | null = null;
  for (const e of events) {
    if (!e.response) current = e;
    else if (guard === "none" || e.key === current.key) shown = { value: e.value, available: e.value.length % 2 === 0 };
  }
  return { requests: fired.length, stale: shown !== null && shown.value !== current.value, shown, final: current.value };
}

export function interleavings(seed: Rng, runs: number, guard: Guard, debounceMs = 0) {
  let stale = 0;
  let requests = 0;
  for (let n = 0; n < runs; n++) {
    const r = typeAndValidate(seed, "username", guard, debounceMs);
    if (r.stale) stale++;
    requests += r.requests;
  }
  return { runs, stale, requestsPerRun: requests / runs };
}
