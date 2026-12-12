import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const device = async () => (await crypto.subtle.generateKey({ name: "X25519" }, false, ["deriveBits"])) as CryptoKeyPair;
const text = (s: string) => new TextEncoder().encode(s);

describe("Challenge 1: encrypt once for every device a person owns", () => {
  it("opens on each listed device and nowhere else", async () => {
    // @ts-expect-error challenge
    const { sealForDevices, openSealed } = await import("./end-to-end-encryption-in-web-apps.js");
    const [laptop, phone, tablet] = [await device(), await device(), await device()];
    const note = text("Q3 board notes: acquisition target is confidential");
    const env = JSON.parse(JSON.stringify(await sealForDevices(note, [{ id: "laptop", publicKey: laptop.publicKey }, { id: "phone", publicKey: phone.publicKey }])));
    expect(new Uint8Array(await openSealed(env, "laptop", laptop.privateKey))).toEqual(note);
    expect(new Uint8Array(await openSealed(env, "phone", phone.privateKey))).toEqual(note);
    await expect(openSealed(env, "tablet", tablet.privateKey)).rejects.toThrow();
    await expect(openSealed(env, "laptop", phone.privateKey)).rejects.toThrow();
  });

  it("rejects a changed ciphertext and a key entry moved to another device id", async () => {
    // @ts-expect-error challenge
    const { sealForDevices, openSealed } = await import("./end-to-end-encryption-in-web-apps.js");
    const [laptop, phone] = [await device(), await device()];
    const seal = async () => JSON.parse(JSON.stringify(await sealForDevices(text("salary bands"), [{ id: "laptop", publicKey: laptop.publicKey }, { id: "phone", publicKey: phone.publicKey }])));
    const a = await seal();
    const b = await seal();
    expect(a.ciphertext).not.toEqual(b.ciphertext);
    const bytes = Uint8Array.from(atob(a.ciphertext), (c) => c.charCodeAt(0));
    bytes[0] = bytes[0]! ^ 1;
    await expect(openSealed({ ...a, ciphertext: btoa(String.fromCharCode(...bytes)) }, "laptop", laptop.privateKey)).rejects.toThrow();
    await expect(openSealed({ ...a, keys: { ...a.keys, laptop: a.keys.phone } }, "laptop", phone.privateKey)).rejects.toThrow();
  });

  it("property: any payload round-trips for every recipient", async () => {
    // @ts-expect-error challenge
    const { sealForDevices, openSealed } = await import("./end-to-end-encryption-in-web-apps.js");
    const rng = mulberry32(125);
    const devices = await Promise.all([0, 1, 2].map(device));
    for (let round = 0; round < 15; round++) {
      const payload = Uint8Array.from({ length: rng.int(0, 300) }, () => rng.int(0, 255));
      const who = devices.slice(0, rng.int(1, 3)).map((d, i) => ({ id: `d${i}`, publicKey: d.publicKey }));
      const env = JSON.parse(JSON.stringify(await sealForDevices(payload, who)));
      for (let i = 0; i < who.length; i++) expect(new Uint8Array(await openSealed(env, `d${i}`, devices[i]!.privateKey))).toEqual(payload);
    }
  });
});

describe("Challenge 2: find the nodes a member updates in an MLS ratchet tree", () => {
  it("matches the array layout of RFC 9420", async () => {
    // @ts-expect-error challenge
    const { treePath } = await import("./end-to-end-encryption-in-web-apps.js");
    expect(treePath(0, 8)).toEqual({ directPath: [1, 3, 7], copath: [2, 5, 11] });
    expect(treePath(5, 8)).toEqual({ directPath: [9, 11, 7], copath: [8, 13, 3] });
    expect(treePath(1, 2)).toEqual({ directPath: [1], copath: [0] });
    expect(treePath(0, 1)).toEqual({ directPath: [], copath: [] });
  });

  it("rejects trees that are not full and leaves outside the tree", async () => {
    // @ts-expect-error challenge
    const { treePath } = await import("./end-to-end-encryption-in-web-apps.js");
    expect(() => treePath(0, 3)).toThrow();
    expect(() => treePath(8, 8)).toThrow();
    expect(() => treePath(-1, 8)).toThrow();
  });

  it("property: the path ends at the root and the copath covers every other leaf exactly once", async () => {
    // @ts-expect-error challenge
    const { treePath } = await import("./end-to-end-encryption-in-web-apps.js");
    const rng = mulberry32(1250);
    const level = (x: number) => { let k = 0; while ((x >> k) & 1) k++; return k; };
    for (let round = 0; round < 200; round++) {
      const k = rng.int(0, 10);
      const n = 2 ** k;
      const leaf = rng.int(0, n - 1);
      const { directPath, copath } = treePath(leaf, n) as { directPath: number[]; copath: number[] };
      expect(directPath.length).toBe(k);
      if (k) expect(directPath.at(-1)).toBe(n - 1);
      const covered = [leaf];
      for (const c of copath) {
        const half = 2 ** level(c) - 1;
        for (let x = c - half; x <= c + half; x += 2) covered.push(x / 2);
      }
      expect(covered.sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });
});
