import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { createLink, createServer, uploadInParts, uploadWhole } from "./resumable-uploads.js";

const make = (seed: number, size: number) => {
  const rng = mulberry32(seed);
  return Uint8Array.from({ length: size }, () => rng.int(0, 255));
};
const size = 100_000;
const partSize = 10_000;
const video = make(166, size);
const file = new Blob([video]);
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

section("MODEL: a 100,000 byte file stands in for a large video, sent in parts of 10,000 bytes");

section("[1/3] The connection drops after 45,000 bytes have gone out, and again after 100,000");
const drops = [45_000, 100_000];
const wholeLink = createLink(drops);
await uploadWhole(file, wholeLink, createServer());
const partLink = createLink(drops);
await uploadInParts(file, partLink, createServer(), { partSize });
table(
  ["upload", "bytes sent", "times the file"],
  [
    ["one request", wholeLink.sent, (wholeLink.sent / size).toFixed(2)],
    ["in parts", partLink.sent, (partLink.sent / size).toFixed(2)],
  ],
);

section("[2/3] The page reloads after 5 parts. The reader has since saved over the file: same name, same size");
const edited = video.slice();
edited.set(make(1660, 20_000), 0);
const resume = async (verify: boolean) => {
  const server = createServer();
  const cut = createLink([50_000]);
  const id = server.create();
  await uploadInParts(file, cut, server, { partSize, id, attempts: 1 }).catch(() => {});
  const link = createLink([]);
  const done = await uploadInParts(new Blob([edited]), link, server, { partSize, id, verify });
  return [same(done.file, edited) ? "the new file" : "old parts mixed with new", done.skipped, link.sent] as const;
};
const trusting = await resume(false);
const checking = await resume(true);
table(
  ["on resume", "server ends up with", "parts skipped", "bytes sent"],
  [
    ["skip by part number", ...trusting],
    ["skip by hash", ...checking],
  ],
);

section("[3/3] The progress bar, when it counts what the server has confirmed");
const marks: number[] = [];
await uploadInParts(file, createLink([35_000]), createServer(), { partSize, onProgress: (n) => marks.push(Math.round((n / size) * 100)) });
console.log(marks.map((m) => `${m}%`).join(" "));

result([
  `the drops cost one request ${(wholeLink.sent / size).toFixed(2)} times the file and parts ${(partLink.sent / size).toFixed(2)} times.`,
  `skipping by part number gave ${trusting[0]}; skipping by hash sent ${checking[2]} bytes and gave ${checking[0]}.`,
  "the confirmed count reached 100% without ever going back.",
]);
