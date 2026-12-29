/**
 * Reading a response body as it arrives: text that survives any chunk boundary,
 * one record at a time, no further ahead than the reader asks, and a stop that
 * reaches the source.
 */

import type { Clock } from "../../../lib/clock.js";

export type LineOptions = {
  /** The longest line accepted, so a missing newline cannot fill memory. */
  maxLength?: number;
};

/** The lines of a UTF-8 byte stream, wherever the chunks happen to be cut. */
export async function* readLines(
  body: ReadableStream<Uint8Array>,
  { maxLength = 1_000_000 }: LineOptions = {},
): AsyncGenerator<string> {
  const reader = body.getReader();
  // One decoder for the whole stream: it keeps the first bytes of a character
  // until the rest arrives.
  const decoder = new TextDecoder();
  let rest = "";
  let finished = false;
  const checked = (line: string) => {
    const text = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (text.length > maxLength) throw new RangeError(`a line is longer than ${maxLength} characters`);
    return text;
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = rest.split("\n");
      // The last piece has no newline yet, so it is not a line yet.
      rest = lines.pop()!;
      for (const line of lines) yield checked(line);
      checked(rest);
      if (done) break;
    }
    if (rest) yield checked(rest);
    finished = true;
  } finally {
    // Reached early by a `break`, a `return` or a throw in the caller's loop.
    // Started and not awaited: on a cloned response the promise waits for the
    // other copy too, and the caller's `break` would wait with it.
    if (!finished) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** One JSON value for each line (NDJSON). Blank lines are skipped. */
export async function* readRecords<T = unknown>(
  body: ReadableStream<Uint8Array>,
  options: LineOptions = {},
): AsyncGenerator<T> {
  let number = 0;
  for await (const line of readLines(body, options)) {
    number += 1;
    if (!line.trim()) continue;
    let value: T;
    try {
      value = JSON.parse(line) as T;
    } catch (cause) {
      throw new SyntaxError(`line ${number} is not JSON`, { cause });
    }
    yield value;
  }
}

/** Counts the bytes that pass through, for a progress line. */
export function countBytes(onBytes: (total: number) => void): TransformStream<Uint8Array, Uint8Array> {
  let total = 0;
  return new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      onBytes(total);
      controller.enqueue(chunk);
    },
  });
}

/**
 * The share of a download that has arrived, or null when the headers cannot say.
 * `Content-Length` counts bytes on the wire and the body you read is decoded, so
 * a compressed response has no honest percentage.
 */
export function fractionDone(received: number, response: Pick<Response, "headers" | "type">): number | null {
  // Across origins `Content-Length` can be read and `Content-Encoding` is hidden
  // unless the server exposes it, so a missing value proves nothing.
  if (response.type === "cors") return null;
  const { headers } = response;
  const encoding = headers.get("content-encoding");
  if (encoding && encoding !== "identity") return null;
  const length = Number(headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return null;
  return Math.min(received / length, 1);
}

export type SourceStats = {
  /** Chunks the source has handed to the stream. */
  sent: number;
  cancelled: boolean;
};

/** A body that hands over one chunk each time the stream has room for it. */
export function pulledBody(chunks: Uint8Array[]): { stream: ReadableStream<Uint8Array>; stats: SourceStats } {
  const stats: SourceStats = { sent: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[stats.sent];
      if (chunk === undefined) return controller.close();
      stats.sent += 1;
      controller.enqueue(chunk);
    },
    cancel() {
      stats.cancelled = true;
    },
  });
  return { stream, stats };
}

/** A body that pushes everything at once, whether or not anyone is reading. */
export function pushedBody(chunks: Uint8Array[]): { stream: ReadableStream<Uint8Array>; stats: SourceStats } {
  const stats: SourceStats = { sent: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        stats.sent += 1;
        controller.enqueue(chunk);
      }
      controller.close();
    },
    cancel() {
      stats.cancelled = true;
    },
  });
  return { stream, stats };
}

/** The pieces between delimiters, even when a delimiter is cut across chunks. */
export function createDelimiterStream(delimiter: string): TransformStream<string, string> {
  if (!delimiter) throw new RangeError("the delimiter cannot be empty");
  let rest = "";
  return new TransformStream({
    transform(chunk, controller) {
      rest += chunk;
      const pieces = rest.split(delimiter);
      rest = pieces.pop()!;
      for (const piece of pieces) controller.enqueue(piece);
    },
    flush(controller) {
      if (rest) controller.enqueue(rest);
    },
  });
}

/** Errors, and cancels the source, when one read waits longer than `ms`. */
export function stallAfter(
  body: ReadableStream<Uint8Array>,
  ms: number,
  clock: Clock,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        let timer = 0;
        const stalled = new Promise<never>((_, reject) => {
          timer = clock.setTimeout(() => {
            const error = new Error(`no data for ${ms} ms`);
            error.name = "TimeoutError";
            reject(error);
          }, ms);
        });
        try {
          const { done, value } = await Promise.race([reader.read(), stalled]);
          if (done) controller.close();
          else controller.enqueue(value);
        } catch (error) {
          reader.cancel(error).catch(() => {});
          throw error;
        } finally {
          clock.clearTimeout(timer);
        }
      },
      cancel: (reason) => reader.cancel(reason),
    },
    // Nothing is read until someone asks, so only the source's time is counted.
    { highWaterMark: 0 },
  );
}
