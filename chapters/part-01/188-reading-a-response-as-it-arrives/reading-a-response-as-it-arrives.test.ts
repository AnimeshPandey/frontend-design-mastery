import { describe, expect, it } from "vitest";
import { advanceAsync, fakeClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  countBytes,
  fractionDone,
  pulledBody,
  pushedBody,
  readLines,
  readRecords,
} from "./reading-a-response-as-it-arrives.js";

const encode = (text: string) => new TextEncoder().encode(text);
const bytes = (...chunks: string[]) => pushedBody(chunks.map(encode)).stream;
const collect = async <T>(source: AsyncIterable<T>) => {
  const out: T[] = [];
  for await (const item of source) out.push(item);
  return out;
};
const settled = () => advanceAsync(fakeClock(), 0);

describe("readLines", () => {
  it("returns the same lines wherever the bytes are cut, multi-byte characters included", async () => {
    const all = encode("Zoë\r\nSão Paulo\n€ 12\n\n𝄞 end");
    const want = ["Zoë", "São Paulo", "€ 12", "", "𝄞 end"];
    for (let at = 0; at <= all.length; at++) {
      const { stream } = pushedBody([all.subarray(0, at), all.subarray(at)]);
      expect(await collect(readLines(stream)), `cut at ${at}`).toEqual(want);
    }
  });

  it("works one byte at a time", async () => {
    const all = encode("né\nà\n");
    const { stream } = pushedBody(Array.from(all, (byte) => Uint8Array.of(byte)));
    expect(await collect(readLines(stream))).toEqual(["né", "à"]);
  });

  it("gives nothing for an empty body and no extra line after a final newline", async () => {
    expect(await collect(readLines(bytes()))).toEqual([]);
    expect(await collect(readLines(bytes("a\n")))).toEqual(["a"]);
  });

  it("refuses a line that never ends, and tells the source to stop", async () => {
    const { stream, stats } = pulledBody([encode("abcd"), encode("efgh"), encode("ijkl")]);
    await expect(collect(readLines(stream, { maxLength: 5 }))).rejects.toThrow(RangeError);
    expect(stats.cancelled).toBe(true);
  });

  it("refuses a long line that arrives in one chunk with its newline", async () => {
    await expect(collect(readLines(bytes("abcdefgh\n"), { maxLength: 5 }))).rejects.toThrow(RangeError);
  });

  it("allows the same length with or without a carriage return", async () => {
    expect(await collect(readLines(bytes("abcde\r\n"), { maxLength: 5 }))).toEqual(["abcde"]);
  });

  it("lets the caller leave although another copy of the body is still unread", async () => {
    const [mine] = pulledBody([encode("a\n"), encode("b\n")]).stream.tee();
    for await (const line of readLines(mine)) if (line === "a") break;
    expect(mine.locked).toBe(false);
  });

  it("cancels the source when the caller breaks out, and frees the stream", async () => {
    const { stream, stats } = pulledBody(Array.from({ length: 50 }, (_, i) => encode(`${i}\n`)));
    for await (const line of readLines(stream)) if (line === "2") break;
    await settled();
    expect(stats.cancelled).toBe(true);
    expect(stats.sent).toBeLessThan(10);
    expect(stream.locked).toBe(false);
  });

  it("cancels the source when the caller's loop throws", async () => {
    const { stream, stats } = pulledBody([encode("a\nb\n"), encode("c\n")]);
    const work = async () => {
      for await (const line of readLines(stream)) throw new Error(line);
    };
    await expect(work()).rejects.toThrow("a");
    expect(stats.cancelled).toBe(true);
  });

  it("passes on an error from the source", async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("connection reset"));
      },
    });
    await expect(collect(readLines(stream))).rejects.toThrow("connection reset");
    expect(stream.locked).toBe(false);
  });

  it("does not cancel a body it read to the end", async () => {
    const { stream, stats } = pulledBody([encode("a\n")]);
    await collect(readLines(stream));
    expect(stats.cancelled).toBe(false);
  });
});

describe("property: the lines are the same however the bytes are cut", () => {
  it("matches splitting the whole text, over 300 random texts and cuts", async () => {
    const rng = mulberry32(188);
    const alphabet = ["a", " ", "é", "€", "𝄞", "\n", "\r\n", '"'];
    for (let run = 0; run < 300; run++) {
      const text = Array.from({ length: rng.int(0, 30) }, () => alphabet[rng.int(0, alphabet.length - 1)]).join("");
      const all = encode(text);
      const chunks: Uint8Array[] = [];
      for (let at = 0; at < all.length; ) {
        const size = rng.int(1, 5);
        chunks.push(all.subarray(at, at + size));
        at += size;
      }
      const want = text.split(/\r?\n/);
      if (want.at(-1) === "") want.pop();
      expect(await collect(readLines(pushedBody(chunks).stream)), JSON.stringify(text)).toEqual(want);
    }
  });
});

describe("readRecords", () => {
  it("parses one value for each line and skips blank ones", async () => {
    expect(await collect(readRecords(bytes('{"a":1}\n\n  \n[2]\n3')))).toEqual([{ a: 1 }, [2], 3]);
  });

  it("names the line that is not JSON and stops the source", async () => {
    const { stream, stats } = pulledBody([encode('1\n2\n'), encode('oops\n'), encode("4\n")]);
    await expect(collect(readRecords(stream))).rejects.toThrow("line 3 is not JSON");
    expect(stats.cancelled).toBe(true);
  });
});

describe("pacing", () => {
  it("a source that waits is only asked for a little more than was read", async () => {
    const { stream, stats } = pulledBody(Array.from({ length: 100 }, (_, i) => encode(`${i}\n`)));
    const lines = readLines(stream);
    for (let i = 0; i < 3; i++) await lines.next();
    await settled();
    expect(stats.sent).toBeLessThanOrEqual(5);
    await lines.return(undefined);
  });
});

describe("progress", () => {
  it("counts bytes, not characters, without changing them", async () => {
    let seen = 0;
    const counted = bytes("é\n", "é\n").pipeThrough(countBytes((total) => (seen = total)));
    expect(await collect(readLines(counted))).toEqual(["é", "é"]);
    expect(seen).toBe(6);
  });

  it("cancelling through the counter still reaches the source", async () => {
    const { stream, stats } = pulledBody(Array.from({ length: 50 }, (_, i) => encode(`${i}\n`)));
    for await (const _line of readLines(stream.pipeThrough(countBytes(() => {})))) break;
    await settled();
    expect(stats.cancelled).toBe(true);
  });

  it("answers only when the length and the bytes measure the same thing", () => {
    const of = (headers: Record<string, string>, type: ResponseType = "basic") => fractionDone(50, { headers: new Headers(headers), type });
    expect(of({ "content-length": "200" })).toBe(0.25);
    expect(of({ "content-length": "200", "content-encoding": "identity" })).toBe(0.25);
    expect(of({ "content-length": "20" })).toBe(1);
    expect(of({ "content-length": "200", "content-encoding": "br" })).toBeNull();
    expect(of({ "content-length": "200" }, "cors")).toBeNull();
    expect(of({})).toBeNull();
    expect(of({ "content-length": "0" })).toBeNull();
    expect(of({ "content-length": "lots" })).toBeNull();
  });
});
