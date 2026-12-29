import { advanceAsync, fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { fractionDone, pulledBody, pushedBody, readLines, readRecords } from "./reading-a-response-as-it-arrives.js";

/** Lets every queued promise step run, so the counts below are settled. */
const settled = () => advanceAsync(fakeClock(), 0);
const encode = (text: string) => new TextEncoder().encode(text);

section("MODEL: a response body as a byte stream, cut and paced by the demo");

section("[1/4] A chunk can end anywhere");
const sent = [{ name: "Zoë" }, { name: "São Paulo" }, { name: "€ 12" }];
const bytes = encode(sent.map((row) => JSON.stringify(row) + "\n").join(""));
const names = (rows: unknown[]) => JSON.stringify(rows);

/** Parses each chunk as it lands. */
const parseEachChunk = (chunks: Uint8Array[]) =>
  chunks.flatMap((chunk) => new TextDecoder().decode(chunk).split("\n").filter(Boolean).map((line) => JSON.parse(line) as unknown));
/** Keeps the text until a newline, but decodes each chunk on its own. */
const decodeEachChunk = (chunks: Uint8Array[]) =>
  chunks.map((chunk) => new TextDecoder().decode(chunk)).join("").split("\n").filter(Boolean).map((line) => JSON.parse(line) as unknown);
const readAll = async (chunks: Uint8Array[]) => {
  const rows: unknown[] = [];
  for await (const row of readRecords(pushedBody(chunks).stream)) rows.push(row);
  return rows;
};

const readers: Array<[string, (chunks: Uint8Array[]) => unknown[] | Promise<unknown[]>]> = [
  ["parse each chunk", parseEachChunk],
  ["buffer lines, decode each chunk alone", decodeEachChunk],
  ["readRecords", readAll],
];
const outcomes: string[][] = [];
for (const [label, read] of readers) {
  let right = 0;
  let threw = 0;
  let silently = 0;
  for (let at = 1; at < bytes.length; at++) {
    try {
      const rows = await read([bytes.subarray(0, at), bytes.subarray(at)]);
      if (names(rows) === names(sent)) right += 1;
      else silently += 1;
    } catch {
      threw += 1;
    }
  }
  outcomes.push([label, String(right), String(threw), String(silently)]);
}
table(["reader", "right", "throws", "wrong, no error"], outcomes);
result([`${bytes.length} bytes cut in two at each of ${bytes.length - 1} places`]);

section("[2/4] Who decides how fast");
const many = Array.from({ length: 100 }, (_, i) => encode(`{"row":${i}}\n`));
const paced: string[][] = [];
for (const [label, make] of [["pushes everything", pushedBody], ["waits to be asked", pulledBody]] as const) {
  const { stream, stats } = make(many);
  const rows = readRecords(stream);
  for (let i = 0; i < 3; i++) await rows.next();
  await settled();
  paced.push([label, "3", String(stats.sent)]);
  await rows.return(undefined);
}
table(["source", "records read", "chunks sent"], paced);
result(["a slow reader of a source that waits holds a few chunks, not the file"]);

section("[3/4] Stopping when you have what you came for");
const stops: string[][] = [];
for (const [label, stop] of [
  [
    "break out of for await",
    async (body: ReadableStream<Uint8Array>) => {
      for await (const line of readLines(body)) if (line.includes('"row":2')) break;
    },
  ],
  [
    "read three chunks, releaseLock()",
    async (body: ReadableStream<Uint8Array>) => {
      const reader = body.getReader();
      for (let i = 0; i < 3; i++) await reader.read();
      reader.releaseLock();
    },
  ],
] as const) {
  const { stream, stats } = pulledBody(many);
  await stop(stream);
  await settled();
  stops.push([label, stats.cancelled ? "yes" : "no", stream.locked ? "yes" : "no"]);
}
table(["how the reader stopped", "source told to stop", "still locked"], stops);
result(["releasing the lock is not cancelling: the source is never told to stop"]);

section("[4/4] A percentage you can defend");
const cases: Array<[string, number, Record<string, string>]> = [
  ["plain, half way", 600, { "content-length": "1200" }],
  ["gzip, all of it", 4800, { "content-length": "1200", "content-encoding": "gzip" }],
  ["no length (chunked)", 4800, {}],
];
table(
  ["response", "bytes read", "bytes / Content-Length", "fractionDone"],
  cases.map(([label, received, raw]) => {
    const length = Number(raw["content-length"]);
    const fraction = fractionDone(received, { headers: new Headers(raw), type: "basic" });
    return [
      label,
      String(received),
      length ? `${Math.round((received / length) * 100)}%` : "no number",
      fraction === null ? "unknown: show bytes" : `${Math.round(fraction * 100)}%`,
    ];
  }),
);
result(["with 4800 bytes decoded from 1200 sent, dividing reads 400%"]);
