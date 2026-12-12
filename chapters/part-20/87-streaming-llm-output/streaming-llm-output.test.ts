import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DEVICES, answer, blocks, createSseParser, frame, naiveParse, onTheWire, rawMarkersVisible, schedule, simulateRender, stopAt, tokenize } from "./streaming-llm-output.js";

describe("parsing and blocks", () => {
  it("joins multi-line data, skips other fields and comments, and waits for the blank line", () => {
    const p = createSseParser();
    expect(p.push(": keep-alive\nevent: x\ndata: a\nda")).toEqual([]);
    expect(p.push("ta:b\n\ndata: c\n")).toEqual(["a\nb"]);
    expect(p.push("\n")).toEqual(["c"]);
    expect(naiveParse([frame("x").slice(0, 9), frame("x").slice(9)]).failures).toBe(2);
  });

  it("keeps a fenced block whole across blank lines and flags unclosed inline markup", () => {
    const text = "para one\n\n```ts\na\n\nb\n```\n\nlast **bo";
    expect(blocks(text)).toEqual({ done: ["para one", "```ts\na\n\nb\n```"], open: "last **bo" });
    expect(rawMarkersVisible(text)).toBe(true);
    expect(rawMarkersVisible("a **b** `c` [d](e)")).toBe(false);
    expect(rawMarkersVisible("x\n\n```ts\nconst a = `b")).toBe(false);
    expect(rawMarkersVisible("see [docs](https://ex")).toBe(true);
  });

  it("property: any split of the wire recovers every token, blocks are lossless, and batching never renders more often", () => {
    for (let seed = 0; seed < 40; seed++) {
      const rng = mulberry32(seed);
      const text = answer(rng, rng.int(1, 6));
      const tokens = tokenize(text);
      expect(tokens.join("")).toBe(text);
      const chunks = schedule(rng, tokens);
      const reads = onTheWire(rng, chunks);
      const p = createSseParser();
      expect(reads.flatMap((r) => p.push(r)).map((d) => JSON.parse(d).delta).join("")).toBe(text);
      const cut = rng.int(1, text.length);
      const { done, open } = blocks(text.slice(0, cut));
      expect([...done, open].join("\n\n")).toBe(text.slice(0, cut));
      for (const b of done) expect((b.match(/^```/gm)?.length ?? 0) % 2).toBe(0);
      const d = DEVICES[seed % 2]!;
      const perToken = simulateRender(chunks, d, "per token");
      const perFrame = simulateRender(chunks, d, "per frame");
      const incremental = simulateRender(chunks, d, "per frame, incremental");
      expect(perFrame.renders).toBeLessThanOrEqual(perToken.renders);
      expect(incremental.charsParsed).toBeLessThanOrEqual(perFrame.charsParsed);
      expect(incremental.renders).toBe(perFrame.renders);
      expect(perToken.lagMs).toBeGreaterThanOrEqual(0);
      const stop = chunks[rng.int(0, chunks.length - 1)]!.at;
      expect(stopAt(chunks, stop, true).tokensAfterStop).toBe(0);
      expect(stopAt(chunks, stop, false).tokensAfterStop).toBe(chunks.filter((c) => c.at > stop).reduce((n, c) => n + c.tokens.length, 0));
    }
  });
});
