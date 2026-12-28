import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createLink, createServer, planParts, uploadInParts, uploadWhole } from "./resumable-uploads.js";

const bytes = (seed: number, size: number) => {
  const rng = mulberry32(seed);
  return Uint8Array.from({ length: size }, () => rng.int(0, 255));
};

describe("resumable uploads", () => {
  it("plans parts that cover the file once, with a short last part", () => {
    expect(planParts(25, 10).map((p) => [p.start, p.end])).toEqual([[0, 10], [10, 20], [20, 25]]);
    expect(planParts(0, 10)).toEqual([]);
    expect(() => planParts(10, 0)).toThrow(RangeError);
  });

  it("starts again from zero when the file goes in one request", async () => {
    const data = bytes(1, 1000);
    const link = createLink([900]);
    expect(await uploadWhole(new Blob([data]), link, createServer())).toEqual(data);
    expect(link.sent).toBe(1900);
  });

  it("gives up after the last attempt", async () => {
    const link = createLink([50, 100, 150]);
    await expect(uploadInParts(new Blob([bytes(2, 100)]), link, createServer(), { partSize: 100, attempts: 3 })).rejects.toThrow("connection dropped");
  });

  it("sends a part again when the server's copy does not match the file", async () => {
    const server = createServer();
    const id = server.create();
    await server.put(id, 0, bytes(3, 10));
    const data = bytes(4, 30);
    const done = await uploadInParts(new Blob([data]), createLink([]), server, { partSize: 10, id });
    expect(done.file).toEqual(data);
    expect(done.skipped).toBe(0);
  });

  it("property: any set of drops ends with the same file, and each drop costs less than one part", async () => {
    for (let seed = 1; seed <= 100; seed++) {
      const rng = mulberry32(seed);
      const size = rng.int(1, 400);
      const partSize = rng.int(1, 50);
      const drops = Array.from({ length: rng.int(0, 4) }, () => rng.int(0, size - 1));
      const data = bytes(seed + 1000, size);
      const link = createLink(drops);
      const marks: number[] = [];
      const done = await uploadInParts(new Blob([data]), link, createServer(), { partSize, attempts: 6, onProgress: (n) => marks.push(n) });
      expect(done.file).toEqual(data);
      expect(marks).toEqual([...marks].sort((a, b) => a - b));
      expect(marks.at(-1)).toBe(size);
      expect(link.sent).toBeLessThanOrEqual(size + drops.length * partSize);
    }
  });
});
