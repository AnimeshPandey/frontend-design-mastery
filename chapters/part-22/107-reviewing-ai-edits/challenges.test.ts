import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type LineHunk = { at: number; remove: number; insert: string[] };
const patch = (lines: string[], hunks: LineHunk[]) => {
  const out = [...lines];
  for (const h of [...hunks].reverse()) out.splice(h.at, h.remove, ...h.insert);
  return out;
};
const lcs = (a: string[], b: string[]) => {
  const L = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i]![j] = a[i] === b[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  return L[0]![0]!;
};
const s = (x: string) => (x === "" ? [] : x.split(""));

describe("Challenge 1 — a minimal line diff, grouped into hunks", () => {
  it("returns one hunk per run of changes, separated by unchanged lines", async () => {
    // @ts-expect-error challenge
    const { diffHunks } = await import("./reviewing-ai-edits.js");
    expect(diffHunks(s("abc"), s("abc"))).toEqual([]);
    expect(diffHunks(s("abc"), s("axc"))).toEqual([{ at: 1, remove: 1, insert: ["x"] }]);
    expect(diffHunks(s("a"), s("ab"))).toEqual([{ at: 1, remove: 0, insert: ["b"] }]);
    expect(diffHunks(s("ab"), s("b"))).toEqual([{ at: 0, remove: 1, insert: [] }]);
    expect(diffHunks(s("abcde"), s("aBcdE"))).toEqual([
      { at: 1, remove: 1, insert: ["B"] },
      { at: 4, remove: 1, insert: ["E"] },
    ]);
    expect(diffHunks(s("abc"), s("xyc"))).toEqual([{ at: 0, remove: 2, insert: ["x", "y"] }]);
  });

  it("property: patching the old lines gives the new ones, with the fewest changed lines", async () => {
    // @ts-expect-error challenge
    const { diffHunks } = await import("./reviewing-ai-edits.js");
    const rng = mulberry32(107);
    const word = () => Array.from({ length: rng.int(0, 12) }, () => "abcd"[rng.int(0, 3)]!);
    for (let t = 0; t < 300; t++) {
      const [a, b] = [word(), word()];
      const hunks: LineHunk[] = diffHunks(a, b);
      expect(patch(a, hunks)).toEqual(b);
      expect(hunks.reduce((n, h) => n + h.remove + h.insert.length, 0)).toBe(a.length + b.length - 2 * lcs(a, b));
      for (let i = 1; i < hunks.length; i++) expect(hunks[i]!.at).toBeGreaterThan(hunks[i - 1]!.at + hunks[i - 1]!.remove);
      expect(hunks.every((h) => h.remove + h.insert.length > 0)).toBe(true);
    }
  });
});

const conflict = (mine: string[], theirs: string[]) => ["<<<<<<< mine", ...mine, "=======", ...theirs, ">>>>>>> theirs"];

describe("Challenge 2 — merge the model's edit with the person's, from the version both started with", () => {
  it("applies changes to different lines, and the same change once", async () => {
    // @ts-expect-error challenge
    const { merge3 } = await import("./reviewing-ai-edits.js");
    expect(merge3(s("abcde"), s("aBcde"), s("abcdE"))).toEqual({ lines: s("aBcdE"), conflicts: 0 });
    expect(merge3(s("abc"), s("aXc"), s("aXc"))).toEqual({ lines: s("aXc"), conflicts: 0 });
    expect(merge3(s("abcd"), s("Abcd"), s("aBcd"))).toEqual({ lines: s("ABcd"), conflicts: 0 });
    expect(merge3(s("abc"), s("abc"), s("abcz"))).toEqual({ lines: s("abcz"), conflicts: 0 });
  });

  it("marks overlapping changes as conflicts, including inserts at the same place and a delete against an edit", async () => {
    // @ts-expect-error challenge
    const { merge3 } = await import("./reviewing-ai-edits.js");
    expect(merge3(s("abc"), s("aMc"), s("aTc"))).toEqual({ lines: ["a", ...conflict(["M"], ["T"]), "c"], conflicts: 1 });
    expect(merge3(s("ab"), s("amb"), s("atb"))).toEqual({ lines: ["a", ...conflict(["m"], ["t"]), "b"], conflicts: 1 });
    expect(merge3(s("abc"), s("ac"), s("aBc"))).toEqual({ lines: ["a", ...conflict([], ["B"]), "c"], conflicts: 1 });
    expect(merge3(s("abcde"), s("aMcdN"), s("aTcdU"))).toEqual({ lines: ["a", ...conflict(["M"], ["T"]), "c", "d", ...conflict(["N"], ["U"])], conflicts: 2 });
  });

  it("joins hunks that overlap through a hunk on the other side into one conflict", async () => {
    // @ts-expect-error challenge
    const { merge3 } = await import("./reviewing-ai-edits.js");
    expect(merge3(s("abcde"), s("aXe"), s("aBcDe"))).toEqual({ lines: ["a", ...conflict(["X"], ["B", "c", "D"]), "e"], conflicts: 1 });
  });
});
