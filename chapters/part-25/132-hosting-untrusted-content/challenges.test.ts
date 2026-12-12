import { describe, expect, it } from "vitest";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0];

describe("Challenge 1: check an upload's extension, signature and markup", () => {
  it("accepts files whose signature matches an allowed extension", async () => {
    // @ts-expect-error challenge
    const { sniffUpload } = await import("./hosting-untrusted-content.js");
    expect(sniffUpload(bytes(PNG, "rest"), "cat.PNG")).toEqual({ ok: true, type: "image/png" });
    expect(sniffUpload(bytes(JPG), "a.b.jpeg")).toEqual({ ok: true, type: "image/jpeg" });
    expect(sniffUpload(bytes("GIF89a.."), "x.gif")).toEqual({ ok: true, type: "image/gif" });
    expect(sniffUpload(bytes("RIFF", [1, 2, 3, 4], "WEBPVP8 "), "x.webp")).toEqual({ ok: true, type: "image/webp" });
    expect(sniffUpload(bytes("%PDF-1.7"), "r.pdf")).toEqual({ ok: true, type: "application/pdf" });
  });

  it("rejects unknown extensions, mismatched signatures and markup", async () => {
    // @ts-expect-error challenge
    const { sniffUpload } = await import("./hosting-untrusted-content.js");
    expect(sniffUpload(bytes(PNG), "x.svg")).toEqual({ ok: false, reason: "extension" });
    expect(sniffUpload(bytes(PNG), "png")).toEqual({ ok: false, reason: "extension" });
    expect(sniffUpload(bytes(JPG), "x.png")).toEqual({ ok: false, reason: "signature" });
    expect(sniffUpload(bytes("RIFF", [1, 2, 3, 4], "WAVE"), "x.webp")).toEqual({ ok: false, reason: "signature" });
    expect(sniffUpload(bytes("<html><script>"), "x.jpg")).toEqual({ ok: false, reason: "signature" });
    expect(sniffUpload(bytes(JPG, "\u00fe\u00ed<SCRIPT>alert(1)</script>"), "x.jpg")).toEqual({ ok: false, reason: "markup" });
    expect(sniffUpload(bytes("GIF89a/*", "<!DocType html>"), "x.gif")).toEqual({ ok: false, reason: "markup" });
  });

  it("only looks for markup in the first 1024 bytes", async () => {
    // @ts-expect-error challenge
    const { sniffUpload } = await import("./hosting-untrusted-content.js");
    const pad = new Array(1100).fill(0x41);
    expect(sniffUpload(bytes(PNG, pad, "<svg>"), "x.png")).toEqual({ ok: true, type: "image/png" });
    expect(sniffUpload(bytes(PNG, pad.slice(0, 1000), "<svg>"), "x.png")).toEqual({ ok: false, reason: "markup" });
  });
});

describe("Challenge 2: build the response headers for serving an upload", () => {
  it("sets the type from the extension and always adds nosniff and the sandbox", async () => {
    // @ts-expect-error challenge
    const { uploadHeaders } = await import("./hosting-untrusted-content.js");
    expect(uploadHeaders("Q3 plan.pdf", { inline: ["image/png", "application/pdf"] })).toEqual({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Q3 plan.pdf"; filename*=UTF-8''Q3%20plan.pdf`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    });
    expect(uploadHeaders("notes.TXT", { inline: [] })["Content-Type"]).toBe("text/plain; charset=utf-8");
    expect(uploadHeaders("page.html", { inline: ["text/html"] })).toMatchObject({
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="page.html"; filename*=UTF-8''page.html`,
    });
  });

  it("keeps the filename from breaking or escaping the header", async () => {
    // @ts-expect-error challenge
    const { uploadHeaders } = await import("./hosting-untrusted-content.js");
    const d = (n: string) => uploadHeaders(n, { inline: [] })["Content-Disposition"];
    expect(d('a"b\r\nSet-Cookie: x=1.txt')).toBe(`attachment; filename="a_b__Set-Cookie: x=1.txt"; filename*=UTF-8''a%22b%0D%0ASet-Cookie%3A%20x%3D1.txt`);
    expect(d("résumé (final)'s.pdf")).toBe(`attachment; filename="r_sum_ (final)'s.pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%28final%29%27s.pdf`);
    expect(d("📎.png")).toBe(`attachment; filename="_.png"; filename*=UTF-8''%F0%9F%93%8E.png`);
    expect(d("../../etc/passwd")).toBe(`attachment; filename="passwd"; filename*=UTF-8''passwd`);
    expect(d("C:\\Users\\me\\")).toBe(`attachment; filename="download"; filename*=UTF-8''download`);
  });
});
