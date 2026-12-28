import { describe, expect, it } from "vitest";
import {
  createFakeNetwork,
  createResolveThenFetcher,
  createSafeFetcher,
  createStringCheckFetcher,
  isPublic,
  Refused,
} from "./outbound-requests-without-ssrf.js";

const PUBLIC = "93.184.215.14";

describe("which addresses are public", () => {
  it("refuses loopback, private, link local and their IPv6 forms", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.31.255.1", "192.168.0.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:7f00:1", "not an address",
      "64:ff9b::7f00:1", "64:ff9b:1::7f00:1", "::7f00:1", "::ffff:0:7f00:1", "fec0::1", "100::1", "5f00::1",
      "2001::1", "2001:db8::1", "2002:7f00:1::1", "3fff::1", "192.0.0.192", "192.0.2.1", "198.51.100.1", "203.0.113.1", "168.63.129.16"]) {
      expect(isPublic(address), address).toBe(false);
    }
    for (const address of [PUBLIC, "8.8.8.8", "172.32.0.1", "2606:4700::1111"]) expect(isPublic(address), address).toBe(true);
  });
});

describe("the three designs", () => {
  it("a word list misses the same address written another way", () => {
    const fetcher = createStringCheckFetcher(createFakeNetwork({}));
    expect(() => fetcher("http://127.0.0.1/")).toThrow(Refused);
    expect(fetcher("http://2130706433/").body).toBe("internal secret");
    expect(fetcher("http://[::ffff:7f00:1]/").address).toBe("::ffff:7f00:1");
  });

  it("resolving first is beaten by a second lookup", () => {
    const net = createFakeNetwork({ "rebind.example": [[PUBLIC], ["127.0.0.1"]] });
    expect(createResolveThenFetcher(net)("http://rebind.example/").body).toBe("internal secret");
  });

  it("the safe one connects to the address it checked", () => {
    const net = createFakeNetwork({ "rebind.example": [[PUBLIC], ["127.0.0.1"]] });
    expect(createSafeFetcher(net)("http://rebind.example/")).toMatchObject({ address: PUBLIC, body: "a public page" });
  });

  it("checks each redirect and stops a loop", () => {
    const inside = createFakeNetwork({ "r.example": [[PUBLIC]] }, { "r.example": { status: 302, location: "http://10.0.0.1/", body: "" } });
    expect(() => createSafeFetcher(inside)("http://r.example/")).toThrow("private address");
    const loop = createFakeNetwork({ "r.example": [[PUBLIC]] }, { "r.example": { status: 301, location: "/again", body: "" } });
    expect(() => createSafeFetcher(loop)("http://r.example/")).toThrow("too many redirects");
  });

  it("refuses other schemes, credentials, ports, unknown names and mixed answers", () => {
    const safe = createSafeFetcher(createFakeNetwork({ "two.example": [[PUBLIC, "10.0.0.1"]], "ok.example": [[PUBLIC]] }));
    for (const url of ["file:///etc/passwd", "http://a:b@ok.example/", "http://ok.example:6379/", "http://nowhere.example/", "http://two.example/"]) {
      expect(() => safe(url), url).toThrow(Refused);
    }
    expect(safe("https://ok.example:443/").address).toBe(PUBLIC);
  });

  it("property: whatever the first answer is, the safe fetcher never ends on an internal address", () => {
    let seed = 11;
    const next = () => (seed = (seed * 48271) % 2147483647);
    const octet = () => next() % 256;
    for (let i = 0; i < 500; i++) {
      const first = [next() % 3 === 0 ? "10" : String(octet()), octet(), octet(), octet()].join(".");
      const net = createFakeNetwork({ "x.example": [[first], ["127.0.0.1"]] });
      try {
        expect(isPublic(createSafeFetcher(net)("http://x.example/").address), first).toBe(true);
      } catch (error) {
        expect(error).toBeInstanceOf(Refused);
        expect(isPublic(first), first).toBe(false);
      }
    }
  });
});
