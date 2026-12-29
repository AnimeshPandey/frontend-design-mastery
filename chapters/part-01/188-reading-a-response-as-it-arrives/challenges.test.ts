import { describe, expect, it } from "vitest";
import { advanceAsync, fakeClock } from "../../../lib/clock.js";
import { createDelimiterStream, pulledBody, stallAfter } from "./reading-a-response-as-it-arrives.js";

const textStream = (chunks: string[]) =>
  new ReadableStream<string>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
const collect = async <T>(stream: ReadableStream<T>) => {
  const out: T[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out;
    out.push(value);
  }
};

describe("challenge 1: createDelimiterStream", () => {
  const split = (chunks: string[], delimiter: string) =>
    collect(textStream(chunks).pipeThrough(createDelimiterStream(delimiter)));

  it("finds a delimiter that is cut across chunks, wherever the cut is", async () => {
    const all = "data: one\n\ndata: two\n\ndata: three";
    for (let at = 0; at <= all.length; at++) {
      expect(await split([all.slice(0, at), all.slice(at)], "\n\n"), `cut at ${at}`).toEqual([
        "data: one",
        "data: two",
        "data: three",
      ]);
    }
  });

  it("hands over a piece as soon as its delimiter arrives", async () => {
    const through = createDelimiterStream(",");
    const writer = through.writable.getWriter();
    const first = through.readable.getReader().read();
    void writer.write("a,b");
    expect((await first).value).toBe("a");
  }, 500);

  it("keeps empty pieces between delimiters and drops only an empty last one", async () => {
    expect(await split(["a||||b||"], "||")).toEqual(["a", "", "b"]);
    expect(await split(["aaa"], "aa")).toEqual(["", "a"]);
    expect(await split([], ",")).toEqual([]);
  });

  it("refuses an empty delimiter", () => {
    expect(() => createDelimiterStream("")).toThrow(RangeError);
  });
});

describe("challenge 2: stallAfter", () => {
  /** Sends the first chunk and then nothing, without closing. */
  const stuck = () => {
    const state = { cancelled: false };
    let sent = false;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          if (sent) return new Promise<void>(() => {});
          sent = true;
          controller.enqueue(Uint8Array.of(1));
        },
        cancel() {
          state.cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );
    return { stream, state };
  };

  it("fails a read that waits too long, and cancels the source", async () => {
    const clock = fakeClock();
    const { stream, state } = stuck();
    const reader = stallAfter(stream, 5000, clock).getReader();
    expect((await reader.read()).value).toEqual(Uint8Array.of(1));
    let failure = "";
    const second = reader.read().catch((error: Error) => (failure = error.name));
    await advanceAsync(clock, 4999);
    expect(failure).toBe("");
    await advanceAsync(clock, 1);
    await second;
    expect(failure).toBe("TimeoutError");
    expect(state.cancelled).toBe(true);
  });

  it("does not count the time the reader spends not reading", async () => {
    const clock = fakeClock();
    const reader = stallAfter(stuck().stream, 1000, clock).getReader();
    await reader.read();
    // Nobody is waiting for the source, so nothing has stalled.
    await advanceAsync(clock, 5000);
    let failure = "";
    const second = reader.read().catch((error: Error) => (failure = error.name));
    await advanceAsync(clock, 999);
    expect(failure).toBe("");
    await advanceAsync(clock, 1);
    await second;
    expect(failure).toBe("TimeoutError");
  });

  it("closes when the source closes", async () => {
    const { stream } = pulledBody([Uint8Array.of(1), Uint8Array.of(2)]);
    const reader = stallAfter(stream, 1000, fakeClock()).getReader();
    expect((await reader.read()).value).toEqual(Uint8Array.of(1));
    expect((await reader.read()).value).toEqual(Uint8Array.of(2));
    expect((await reader.read()).done).toBe(true);
  });

  it("passes a cancel on to the source", async () => {
    const { stream, stats } = pulledBody([Uint8Array.of(1), Uint8Array.of(2), Uint8Array.of(3)]);
    const reader = stallAfter(stream, 1000, fakeClock()).getReader();
    await reader.read();
    await reader.cancel();
    expect(stats.cancelled).toBe(true);
  });
});
