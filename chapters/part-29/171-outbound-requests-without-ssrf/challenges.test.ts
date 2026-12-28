import { describe, expect, it } from "vitest";
import { createFakeNetwork, Refused } from "./outbound-requests-without-ssrf.js";

const PUBLIC = "93.184.215.14";

describe("Challenge 1: only the hosts you named", () => {
  it("matches the host exactly, on every hop, over https", async () => {
    // @ts-expect-error challenge
    const { createAllowlistFetcher } = await import("./outbound-requests-without-ssrf.js");
    const net = createFakeNetwork(
      {
        "api.partner.example": [[PUBLIC]],
        "moved.partner.example": [[PUBLIC]],
        "inside.partner.example": [["10.0.0.5"]],
        "api.partner.example.attacker.example": [[PUBLIC]],
      },
      { "moved.partner.example": { status: 302, location: "https://attacker.example/", body: "" } },
    );
    const get = createAllowlistFetcher(net, ["api.partner.example", "moved.partner.example", "inside.partner.example"]);
    expect(get("https://api.partner.example/v1").body).toBe("a public page");
    for (const url of [
      "http://api.partner.example/v1",
      "https://api.partner.example.attacker.example/",
      "https://moved.partner.example/",
      "https://inside.partner.example/",
    ]) {
      expect(() => get(url), url).toThrow(Refused);
    }
  });
});

describe("Challenge 2: stop reading a body that is too big", () => {
  it("throws at the limit and pulls no more chunks", async () => {
    // @ts-expect-error challenge
    const { readAtMost } = await import("./outbound-requests-without-ssrf.js");
    let pulled = 0;
    async function* chunks(count: number) {
      for (let i = 0; i < count; i++) {
        pulled++;
        yield new Uint8Array(10).fill(i);
      }
    }
    expect((await readAtMost(chunks(3), 30)).length).toBe(30);
    pulled = 0;
    await expect(readAtMost(chunks(1000), 25)).rejects.toThrow(Refused);
    expect(pulled).toBe(3);
  });
});
