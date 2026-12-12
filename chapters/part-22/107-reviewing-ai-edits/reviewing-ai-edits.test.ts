import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { APPLY, FORMATS, REVIEW, aiEdits, apply, applying, changes, format, review, type AiEdit } from "./reviewing-ai-edits.js";

const edit = (user: AiEdit["user"], ambiguous = false): AiEdit => ({ lines: 100, hunks: [{ start: 40, end: 44, added: 2 }], seconds: 10, user, ambiguous: [ambiguous] });

describe("reviewing AI edits", () => {
  it("loses every concurrent edit when the whole file is replaced", () => {
    expect(apply(edit([{ at: 10, kind: "insert" }, { at: 90, kind: "change" }]), APPLY[0])).toEqual({ lost: 2, wrong: 0, failed: 0, conflicts: 0 });
  });

  it("misplaces a line-number patch after an insert above it, and overwrites an edit inside it", () => {
    expect(apply(edit([{ at: 10, kind: "insert" }]), APPLY[1]).wrong).toBe(1);
    expect(apply(edit([{ at: 10, kind: "insert" }, { at: 20, kind: "delete" }]), APPLY[1]).wrong).toBe(0);
    expect(apply(edit([{ at: 41, kind: "change" }]), APPLY[1])).toEqual({ lost: 1, wrong: 0, failed: 0, conflicts: 0 });
  });

  it("fails a search when the person touched the hunk or its context, or the text is not unique", () => {
    expect(apply(edit([{ at: 44, kind: "change" }]), APPLY[2]).failed).toBe(1);
    expect(apply(edit([{ at: 10, kind: "insert" }]), APPLY[2]).failed).toBe(0);
    expect(apply(edit([], true), APPLY[2]).failed).toBe(1);
  });

  it("merges from the base without losses, with conflicts only inside hunks", () => {
    expect(apply(edit([{ at: 44, kind: "change" }, { at: 10, kind: "insert" }]), APPLY[3])).toEqual({ lost: 0, wrong: 0, failed: 0, conflicts: 0 });
    expect(apply(edit([{ at: 43, kind: "delete" }]), APPLY[3]).conflicts).toBe(1);
  });

  it("property: a three-way merge never loses, misplaces or fails a hunk, and each finer review keeps fewer unwanted hunks", () => {
    for (let seed = 0; seed < 5; seed++) {
      const es = aiEdits(mulberry32(seed), 200);
      const merge = applying(es, APPLY[3]);
      expect(merge.lost + merge.wrong + merge.failed).toBe(0);
      expect(applying(es, APPLY[0]).lost).toBe(merge.userEdits);
      expect(merge.conflicts).toBeLessThanOrEqual(applying(es, APPLY[2]).failed);
      const [whole, , search] = FORMATS.map((f) => format(mulberry32(seed + 1), es, f));
      expect(search!.tokens).toBeLessThan(whole!.tokens);
      const cs = changes(mulberry32(seed + 2), 300);
      const [all, each] = REVIEW.map((r) => review(mulberry32(seed + 3), cs, r));
      expect(each!.shippedPer1000).toBeLessThan(all!.shippedPer1000);
      expect(each!.discardedPer1000).toBe(0);
    }
  });
});
