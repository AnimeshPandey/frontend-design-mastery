import type { Rng } from "../../../lib/rng.js";

export function twoProportionZ(convA: number, nA: number, convB: number, nB: number): number {
  const pooled = (convA + convB) / (nA + nB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / nA + 1 / nB));
  return se === 0 ? 0 : (convB / nB - convA / nA) / se;
}

/** Both arms get the same treatment; returns the z score at each of `looks` evenly spaced checks. */
export function aaTest(rng: Rng, usersPerArm: number, looks: number, rate: number): number[] {
  const z: number[] = [];
  let a = 0;
  let b = 0;
  const step = usersPerArm / looks;
  for (let n = 1; n <= usersPerArm; n++) {
    if (rng.next() < rate) a++;
    if (rng.next() < rate) b++;
    if (n % step === 0) z.push(twoProportionZ(a, n, b, n));
  }
  return z;
}

export const Z_95 = 1.959964;

export function falsePositives(rng: Rng, runs: number, usersPerArm: number, looks: number, rate = 0.1) {
  let oneLook = 0;
  let peeking = 0;
  for (let r = 0; r < runs; r++) {
    const z = aaTest(rng, usersPerArm, looks, rate);
    if (Math.abs(z.at(-1)!) > Z_95) oneLook++;
    if (z.some((v) => Math.abs(v) > Z_95)) peeking++;
  }
  return { runs, oneLookRate: oneLook / runs, peekingRate: peeking / runs };
}

/** Sample ratio mismatch: z for observed assignment counts against the intended share of A. */
export function sampleRatioZ(nA: number, nB: number, shareA = 0.5): number {
  const n = nA + nB;
  return (nA - n * shareA) / Math.sqrt(n * shareA * (1 - shareA));
}

export const SRM_Z = 3.290527;
export const srmFlagged = (nA: number, nB: number, shareA = 0.5) => Math.abs(sampleRatioZ(nA, nB, shareA)) > SRM_Z;
