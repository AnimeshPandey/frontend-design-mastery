import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1: text that remembers who wrote each character", () => {
  it("merges neighbouring spans by the same author and labels each paragraph", async () => {
    // @ts-expect-error challenge
    const { createAttributedText } = await import("./ai-disclosure-and-content-provenance.js");
    const t = createAttributedText();
    t.insert(0, "Our spring range is here.", "ai");
    t.insert(4, "new ", "ai");
    t.insert(t.length(), "\n\nShop now", "human");
    expect(t.spans()).toEqual([
      { by: "ai", text: "Our new spring range is here." },
      { by: "human", text: "\n\nShop now" },
    ]);
    expect(t.paragraphs()).toEqual([
      { text: "Our new spring range is here.", aiShare: 1, label: "AI-generated" },
      { text: "Shop now", aiShare: 0, label: "" },
    ]);
  });

  it("splits a span when someone edits inside it, and counts shares per paragraph", async () => {
    // @ts-expect-error challenge
    const { createAttributedText } = await import("./ai-disclosure-and-content-provenance.js");
    const t = createAttributedText();
    t.insert(0, "abcdefghij", "ai");
    t.remove(2, 6);
    t.insert(2, "XYZW", "human");
    expect(t.spans()).toEqual([
      { by: "ai", text: "ab" },
      { by: "human", text: "XYZW" },
      { by: "ai", text: "ij" },
    ]);
    expect(t.paragraphs()).toEqual([{ text: "abXYZWij", aiShare: 0.5, label: "AI-generated" }]);
    t.insert(0, "Q", "human");
    expect(t.paragraphs()[0]).toEqual({ text: "QabXYZWij", aiShare: 0.44, label: "AI-assisted" });
    t.remove(0, t.length());
    expect(t.spans()).toEqual([]);
    expect(t.paragraphs()).toEqual([{ text: "", aiShare: 0, label: "" }]);
  });

  it("refuses positions outside the text and unknown authors", async () => {
    // @ts-expect-error challenge
    const { createAttributedText } = await import("./ai-disclosure-and-content-provenance.js");
    const t = createAttributedText();
    t.insert(0, "hello", "human");
    expect(() => t.insert(6, "x", "human")).toThrow(RangeError);
    expect(() => t.insert(-1, "x", "human")).toThrow(RangeError);
    expect(() => t.remove(3, 3)).toThrow(RangeError);
    expect(() => t.insert(0, "x", "robot")).toThrow(RangeError);
  });

  it("property: the text matches a plain string after any edits, and shares stay between 0 and 1", async () => {
    // @ts-expect-error challenge
    const { createAttributedText } = await import("./ai-disclosure-and-content-provenance.js");
    const rng = mulberry32(118);
    const t = createAttributedText();
    let plain = "";
    for (let i = 0; i < 500; i++) {
      if (plain.length > 0 && rng.next() < 0.4) {
        const at = rng.int(0, plain.length - 1);
        const n = rng.int(1, Math.min(5, plain.length - at));
        t.remove(at, n);
        plain = plain.slice(0, at) + plain.slice(at + n);
      } else {
        const at = rng.int(0, plain.length);
        const s = rng.next() < 0.1 ? "\n\n" : "abcdef".slice(0, rng.int(1, 6));
        t.insert(at, s, rng.next() < 0.5 ? "ai" : "human");
        plain = plain.slice(0, at) + s + plain.slice(at);
      }
      expect(t.spans().map((s: { text: string }) => s.text).join("")).toBe(plain);
      const sp = t.spans();
      for (let j = 1; j < sp.length; j++) expect(sp[j].by).not.toBe(sp[j - 1].by);
    }
    expect(t.paragraphs().map((p: { text: string }) => p.text)).toEqual(plain.split("\n\n"));
    for (const p of t.paragraphs()) expect(p.aiShare >= 0 && p.aiShare <= 1).toBe(true);
  });
});

describe("Challenge 2: what to show for an image's content credentials", () => {
  const AI = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
  const CAMERA = "http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture";
  const COMPOSITE = "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia";
  const trust = new Set(["Example Image Studio", "Example Camera Co"]);
  const asset = (manifest?: object) => ({ hash: "h1", manifest });

  it("shows a verified source only when the signature, the file hash and the signer all check out", async () => {
    // @ts-expect-error challenge
    const { credentialBadge } = await import("./ai-disclosure-and-content-provenance.js");
    const m = { signer: "Example Image Studio", signatureValid: true, boundHash: "h1", digitalSourceType: AI };
    expect(credentialBadge(asset(m), trust)).toEqual({ status: "verified", signer: "Example Image Studio", label: "Created with AI" });
    expect(credentialBadge(asset({ ...m, digitalSourceType: COMPOSITE }), trust).label).toBe("Edited with AI");
    expect(credentialBadge(asset({ ...m, signer: "Example Camera Co", digitalSourceType: CAMERA }), trust).label).toBe("Captured with a camera");
    expect(credentialBadge(asset({ ...m, digitalSourceType: "trainedAlgorithmicMedia" }), trust).label).toBe("Source not stated");
    expect(credentialBadge(asset({ ...m, digitalSourceType: undefined }), trust).label).toBe("Source not stated");
  });

  it("never turns missing, broken or unknown credentials into a claim", async () => {
    // @ts-expect-error challenge
    const { credentialBadge } = await import("./ai-disclosure-and-content-provenance.js");
    const m = { signer: "Example Camera Co", signatureValid: true, boundHash: "h1", digitalSourceType: CAMERA };
    expect(credentialBadge(asset(), trust)).toEqual({ status: "none", label: "No content credentials" });
    expect(credentialBadge(asset({ ...m, boundHash: "h0" }), trust)).toEqual({ status: "invalid", label: "Content credentials do not match this file" });
    expect(credentialBadge(asset({ ...m, signatureValid: false }), trust).status).toBe("invalid");
    expect(credentialBadge(asset({ ...m, signer: "Totally Real Camera" }), trust)).toEqual({ status: "untrusted", signer: "Totally Real Camera", label: "Signed by an issuer we do not recognize" });
  });
});
