import { describe, expect, it } from "vitest";

const RANGE = [
  "003D68EB55068C33ACE09247EE4C639306B:3",
  "1e4c9b93f3f0682250b6cf8331b7ee68fd8:9545824",
  "1E4D9B93F3F0682250B6CF8331B7EE68FD8:0",
  "",
].join("\r\n");

describe("Challenge 1: check a password against breach lists without sending it", () => {
  it("sends only the first 5 characters of the SHA-1 and matches the suffix", async () => {
    // @ts-expect-error challenge
    const { pwnedCount } = await import("./account-takeover-and-abuse-defense.js");
    const calls: string[] = [];
    const fetchRange = async (prefix: string) => (calls.push(prefix), RANGE);
    expect(await pwnedCount("password", fetchRange)).toBe(9545824);
    expect(calls).toEqual(["5BAA6"]);
  });

  it("returns 0 when the suffix is missing or only a padding entry", async () => {
    // @ts-expect-error challenge
    const { pwnedCount } = await import("./account-takeover-and-abuse-defense.js");
    expect(await pwnedCount("correct horse battery staple", async () => RANGE)).toBe(0);
    expect(await pwnedCount("password", async () => "1E4C9B93F3F0682250B6CF8331B7EE68FD8:0\n")).toBe(0);
    expect(await pwnedCount("password", async () => "")).toBe(0);
  });
});

describe("Challenge 2: limit sign-in failures without letting attackers lock people out", () => {
  it("challenges an account and denies an address after too many failures", async () => {
    // @ts-expect-error challenge
    const { createLoginLimiter } = await import("./account-takeover-and-abuse-defense.js");
    const l = createLoginLimiter({ perAccount: 3, perIp: 5, windowMs: 1_000 });
    for (let i = 0; i < 3; i++) l.record("ana", `10.0.0.${i}`, false, i);
    expect(l.check("ana", "10.0.0.9", 10)).toBe("challenge");
    expect(l.check("bo", "10.0.0.9", 10)).toBe("allow");
    for (let i = 0; i < 5; i++) l.record(`user${i}`, "6.6.6.6", false, 20 + i);
    expect(l.check("bo", "6.6.6.6", 30)).toBe("deny");
    expect(l.check("ana", "6.6.6.6", 30)).toBe("deny");
  });

  it("forgets failures outside the window and clears an account on success", async () => {
    // @ts-expect-error challenge
    const { createLoginLimiter } = await import("./account-takeover-and-abuse-defense.js");
    const l = createLoginLimiter({ perAccount: 2, perIp: 2, windowMs: 100 });
    l.record("ana", "1.1.1.1", false, 0);
    l.record("ana", "1.1.1.1", false, 50);
    expect(l.check("ana", "2.2.2.2", 99)).toBe("challenge");
    expect(l.check("ana", "1.1.1.1", 99)).toBe("deny");
    expect(l.check("ana", "2.2.2.2", 100)).toBe("allow");
    expect(l.check("ana", "1.1.1.1", 150)).toBe("allow");
    l.record("ana", "3.3.3.3", false, 200);
    l.record("ana", "4.4.4.4", false, 201);
    l.record("ana", "5.5.5.5", true, 202);
    expect(l.check("ana", "6.6.6.6", 203)).toBe("allow");
    l.record("bo", "7.7.7.7", false, 300);
    l.record("bo", "7.7.7.7", true, 301);
    expect(l.check("cy", "7.7.7.7", 302)).toBe("allow");
    l.record("cy", "7.7.7.7", false, 303);
    expect(l.check("cy", "7.7.7.7", 304)).toBe("deny");
  });
});
