import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, REPORT, RELEASE, TRIAGE, YEAR, backlog, breaks, detect, falseDays, issues, liveDays, report, triage, type Backlog, type Issue } from "./accessibility-compliance-at-scale.js";

const issue = (over: Partial<Issue>): Issue => ({ day: 100, automatable: false, widget: false, blocking: false, auditFinds: true, checkRolls: [0.9, 0.5, 0.9, 0.9, 0.9, 0.9], ...over });

describe("accessibility compliance at scale", () => {
  it("keeps an issue live until the first check that can see it", () => {
    expect(liveDays(issue({ automatable: true }), DETECT[0])).toBe(YEAR - 100);
    expect(liveDays(issue({ automatable: true }), DETECT[1])).toBe(0);
    expect(liveDays(issue({ auditFinds: false }), DETECT[1])).toBe(2 * YEAR - 100);
    expect(liveDays(issue({}), DETECT[3])).toBe(RELEASE - (100 % RELEASE) + RELEASE);
    expect(liveDays(issue({ checkRolls: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9] }), DETECT[3])).toBe(YEAR - 100);
    const prevented = issue({ widget: true, checkRolls: [0.9, 0.9, 0.9, 0.9, 0.9, 0.1] });
    expect(detect([prevented], DETECT[1]).shipped).toBe(1);
    expect(detect([prevented], DETECT[2]).shipped).toBe(0);
  });

  it("fixes in priority order within the quarter's capacity", () => {
    const b = (over: Partial<Backlog>): Backlog => ({ blocking: false, serious: false, levelA: true, sessions: 100, effort: 5, age: 0.5, ...over });
    const bs = [b({ blocking: true, sessions: 50_000, effort: 5 }), ...Array.from({ length: 30 }, () => b({ effort: 4 }))];
    const cheap = triage(bs, TRIAGE[2]);
    const impact = triage(bs, TRIAGE[3]);
    expect(cheap.fixed).toBe(30);
    expect(cheap.blockedSessions).toBe(50_000);
    expect(impact.blockedSessions).toBe(0);
    expect(impact.impactLeft).toBeLessThan(cheap.impactLeft);
  });

  it("counts the days a conformance claim stays false", () => {
    const manual = { day: 20, automatable: false, reported: false, checkFinds: false };
    expect(REPORT.map((p) => falseDays(manual, p, 2 * YEAR))).toEqual([2 * YEAR - 20, YEAR - 20, 2 * YEAR - 20, RELEASE]);
    expect(falseDays({ ...manual, automatable: true }, REPORT[2], 2 * YEAR)).toBe(0);
    expect(falseDays({ ...manual, reported: true }, REPORT[0], 2 * YEAR)).toBe(90);
  });

  it("property: each added control never lets more issues live longer, and the full report is never wrong for long", () => {
    for (let seed = 0; seed < 5; seed++) {
      const de = DETECT.map((p) => detect(issues(mulberry32(seed), 400), p));
      for (let i = 1; i < de.length; i++) expect(de[i]!.avg).toBeLessThanOrEqual(de[i - 1]!.avg);
      const tr = TRIAGE.map((p) => triage(backlog(mulberry32(seed + 1), 400), p));
      expect(Math.min(...tr.map((r) => r.impactLeft))).toBe(tr[3]!.impactLeft);
      const r = report(breaks(mulberry32(seed + 2), 2), REPORT[3], 2);
      expect(r.longest).toBeLessThanOrEqual(RELEASE);
    }
  });
});
