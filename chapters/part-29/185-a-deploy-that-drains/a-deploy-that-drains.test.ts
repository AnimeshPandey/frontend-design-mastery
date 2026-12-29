import { describe, expect, it } from "vitest";
import { FLEET, PLANS, replace, traffic, type Outcome, type Plan } from "./a-deploy-that-drains.js";

const counts = (plan: Plan | null, fleet = FLEET) => {
  const { outcomes, exitedAt } = replace(traffic(), plan, fleet);
  const count = (outcome: Outcome) => outcomes.filter((o) => o === outcome).length;
  return { cut: count("cut"), refused: count("refused"), handed: count("handed over"), exit: exitedAt - fleet.signalAt, outcomes };
};

describe("replacing an instance", () => {
  it("cuts and refuses when nothing handles the signal", () => {
    expect(counts(PLANS["no handler"])).toMatchObject({ cut: 8, refused: 26, exit: 0 });
  });

  it("is kept alive to the limit by busy connections when the server only closes", () => {
    expect(counts(PLANS["close, then wait"])).toMatchObject({ cut: 5, refused: 16, exit: 30_000 });
    expect(counts(PLANS["listen 6 s more, keep connections"])).toMatchObject({ cut: 5, refused: 0, exit: 30_000 });
  });

  it("refuses callers when it stops listening before the balancer stops choosing it", () => {
    expect(counts(PLANS["listen 2 s more, close each"]).refused).toBe(16);
    expect(counts(PLANS["listen 6 s more, close each"])).toMatchObject({ cut: 2, refused: 0, exit: 30_000 });
  });

  it("finishes early and loses nothing once streams are handed over", () => {
    expect(counts(PLANS["and hand streams over"])).toMatchObject({ cut: 0, refused: 0, handed: 2, exit: 11_000 });
  });

  it("property: the full plan loses nothing whenever the signal arrives", () => {
    for (let signalAt = 500; signalAt <= 30_000; signalAt += 700) {
      expect(counts(PLANS["and hand streams over"], { ...FLEET, signalAt }), `signal at ${signalAt}`).toMatchObject({ cut: 0, refused: 0 });
    }
  });

  it("cuts only streams once every connection is closed after its answer", () => {
    const requests = traffic();
    const { outcomes } = replace(requests, PLANS["listen 6 s more, close each"], FLEET);
    expect(requests.filter((_, i) => outcomes[i] === "cut").map((r) => r.client)).toEqual(["stream-1", "stream-2"]);
  });

  it("gives every request an outcome", () => {
    for (const plan of Object.values(PLANS)) {
      const { outcomes } = replace(traffic(), plan, FLEET);
      expect(outcomes).toHaveLength(203);
      expect(outcomes.every(Boolean)).toBe(true);
    }
  });
});
