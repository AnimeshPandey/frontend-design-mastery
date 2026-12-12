import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { LABEL, MARK, SHOW, documents, images, label, mark, show, uploads } from "./ai-disclosure-and-content-provenance.js";

section("MODEL: a brand studio that generates images and drafts copy, and a marketplace that shows images people upload");

section("[1/3] 10,000 generated images: 40% seen only on the site, 35% uploaded to platforms (40% keep metadata), 15% screenshotted, 10% cropped in an editor (30% keep credentials)");
const mk = MARK.map((m) => ({ how: m.how, ...mark(images(mulberry32(118), 10_000), m) }));
const pc = (x: number) => `${x.toFixed(0)}%`;
table(
  ["how the image says it was generated", "on the site", "after a platform upload", "after a screenshot", "after crop and edit", "overall"],
  mk.map((r) => [r.how, pc(r.site), pc(r.platform), pc(r.screenshot), pc(r.edit), pc(r.overall)]),
);

section("[2/3] 2,000 documents of 12 paragraphs drafted and edited by people and the assistant");
const ps = documents(mulberry32(1181), 2_000);
const lb = LABEL.map((l) => ({ how: l.how, ...label(ps, l) }));
table(
  ["how 'AI-generated' is decided", "human paragraphs labeled AI, per 1,000", "mostly AI paragraphs not labeled, per 1,000", "of them pasted from another tool"],
  lb.map((r) => [r.how, r.over.toFixed(0), r.under.toFixed(0), r.pasted.toFixed(0)]),
);

section("[3/3] 10,000 uploads to a marketplace; 25% carry content credentials, some broken, copied or signed by an unknown issuer");
const us = uploads(mulberry32(1182), 10_000);
const sh = SHOW.map((s) => ({ how: s.how, ...show(us, s) }));
table(
  ["what the marketplace shows", "badges on altered or copied images", "badges from signers not on the trust list", "AI images presented as not AI"],
  sh.map((r) => [r.how, r.badgedBroken, r.badgedUntrusted, r.aiAsNotAi]),
);

result([
  `a label in the product reached ${pc(mk[0]!.overall)} of where the images went; a manifest the CDN dropped reached ${pc(mk[1]!.overall)}; keeping it through the CDN reached ${pc(mk[2]!.overall)}, and adding a watermark that finds the manifest again reached ${pc(mk[3]!.overall)}, ${pc(mk[3]!.screenshot)} even after screenshots`,
  `labeling whole documents marked ${lb[0]!.over.toFixed(0)} human paragraphs per 1,000 as AI; labeling by last editor got ${lb[1]!.over.toFixed(0)} wrong one way and ${lb[1]!.under.toFixed(0)} the other; tracking each paragraph's share of AI characters got ${lb[2]!.over.toFixed(0)} wrong one way and missed ${lb[2]!.under.toFixed(0)}, every one pasted from a tool it could not see`,
  `badging any manifest showed ${sh[0]!.badgedBroken} badges on altered or copied images and called ${sh[0]!.aiAsNotAi} AI images not AI; validating and checking a trust list removed the bad badges, and showing missing credentials as unknown brought AI images called not AI from ${sh[2]!.aiAsNotAi} to ${sh[3]!.aiAsNotAi}`,
]);
