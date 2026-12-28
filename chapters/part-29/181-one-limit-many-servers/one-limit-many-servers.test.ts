import { describe, expect, it } from "vitest";
import { LIMITERS, burst, perServer, readThenWrite, sharedWindow, slidingLog, tokenBucket } from "./one-limit-many-servers.js";

const limit = { max: 10, windowSeconds: 10 };
const passed = (answers: boolean[]) => answers.filter(Boolean).length;

describe("limiters", () => {
  it("per server counters allow the limit once for each server", () => {
    expect(passed(perServer(limit)(burst(0, 100, 4)))).toBe(40);
    expect(passed(perServer(limit)(burst(0, 100, 1)))).toBe(10);
  });

  it("read then write is right one at a time and wrong for a batch", () => {
    const serial = readThenWrite(limit);
    expect(passed(burst(0, 30).map((r) => serial([r])[0]!))).toBe(10);
    expect(passed(readThenWrite(limit)(burst(0, 30)))).toBe(30);
  });

  it("a fixed window resets at its edge, a sliding log does not", () => {
    const fixed = sharedWindow(limit);
    fixed(burst(9, 20));
    expect(passed(fixed(burst(10, 20)))).toBe(10);
    const sliding = slidingLog(limit);
    sliding(burst(9, 20));
    expect(passed(sliding(burst(18.9, 20)))).toBe(0);
    expect(passed(sliding(burst(19, 20)))).toBe(10);
  });

  it("a token bucket refills with time", () => {
    const bucket = tokenBucket(limit);
    expect(passed(bucket(burst(0, 20)))).toBe(10);
    expect(passed(bucket(burst(3, 20)))).toBe(3);
  });

  it("property: no limiter allows anything once a shared limit of nothing is set", () => {
    for (const make of Object.values(LIMITERS)) expect(passed(make({ max: 0, windowSeconds: 10 })(burst(1, 8)))).toBe(0);
  });
});
