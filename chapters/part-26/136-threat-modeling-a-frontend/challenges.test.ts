import { describe, expect, it } from "vitest";

describe("Challenge 1: list the data flows that cross a trust boundary", () => {
  const zones = { browser: "user device", extension: "user device", bff: "our servers", api: "our servers", cdn: "vendor", analytics: "vendor" };

  it("keeps flows between zones, in input order, labelled with their boundary", async () => {
    // @ts-expect-error challenge
    const { crossings } = await import("./threat-modeling-a-frontend.js");
    const flows = [
      { from: "browser", to: "bff", data: "session cookie" },
      { from: "bff", to: "api", data: "access token" },
      { from: "browser", to: "analytics", data: "page views" },
      { from: "extension", to: "browser", data: "DOM reads" },
      { from: "cdn", to: "browser", data: "scripts" },
    ];
    expect(crossings(zones, flows)).toEqual([
      { from: "browser", to: "bff", data: "session cookie", boundary: "user device -> our servers" },
      { from: "browser", to: "analytics", data: "page views", boundary: "user device -> vendor" },
      { from: "cdn", to: "browser", data: "scripts", boundary: "vendor -> user device" },
    ]);
  });

  it("drops repeated flows and rejects elements with no zone", async () => {
    // @ts-expect-error challenge
    const { crossings } = await import("./threat-modeling-a-frontend.js");
    const twice = [
      { from: "browser", to: "bff", data: "form" },
      { from: "browser", to: "bff", data: "form" },
      { from: "browser", to: "bff", data: "file" },
    ];
    expect(crossings(zones, twice).map((f: { data: string }) => f.data)).toEqual(["form", "file"]);
    expect(() => crossings(zones, [{ from: "browser", to: "printer", data: "pdf" }])).toThrow(/printer/);
    expect(crossings(zones, [])).toEqual([]);
  });
});

describe("Challenge 2: plan fixes into quarters by expected loss per engineer-day", () => {
  const th = (id: string, likelihood: number, impact: number, cost: number) => ({ id, likelihood, impact, cost });

  it("fills each quarter in ratio order, skipping fixes that do not fit and keeping them for later", async () => {
    // @ts-expect-error challenge
    const { planFixes } = await import("./threat-modeling-a-frontend.js");
    const ts = [th("A", 0.5, 100, 8), th("B", 0.2, 100, 2), th("C", 0.9, 100, 9), th("D", 0.1, 30, 1), th("E", 0.3, 50, 5)];
    expect(planFixes(ts, { capacity: 10, quarters: 2 })).toEqual({
      quarters: [["B", "A"], ["C", "D"]],
      left: ["E"],
      unschedulable: [],
    });
  });

  it("breaks ties by id and never schedules a fix bigger than a quarter", async () => {
    // @ts-expect-error challenge
    const { planFixes } = await import("./threat-modeling-a-frontend.js");
    const ts = [th("Z", 0.5, 10, 1), th("Y", 0.5, 10, 1), th("BIG", 1, 1000, 30)];
    expect(planFixes(ts, { capacity: 20, quarters: 1 })).toEqual({ quarters: [["Y", "Z"]], left: [], unschedulable: ["BIG"] });
    expect(planFixes([], { capacity: 5, quarters: 3 })).toEqual({ quarters: [[], [], []], left: [], unschedulable: [] });
  });
});
