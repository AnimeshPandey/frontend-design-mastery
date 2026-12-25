# 118 · AI Disclosure and Content Provenance

> Level: L5 · Part 23 · Builds on: 90, 18, 81

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/118-ai-disclosure-and-content-provenance/).
<!-- casebook:end -->

## The problem

A brand studio product generates campaign images and drafts marketing copy, and its customers publish both. From 2 August 2026 the EU AI Act's transparency rules apply; generative systems already on the market had until 2 December 2026 to start marking their output. Article 50(2) says providers of systems that generate images, audio, video or text must mark the output in a machine-readable way so it can be detected as artificially generated. Article 50(4) says deployers must disclose deep fakes, and must disclose AI-generated text published to inform the public on matters of public interest, unless a person reviewed it and someone holds editorial responsibility. Customers started asking two questions: how do our images carry that mark once they leave your product, and which parts of this document did the assistant write?

The first version answered with a small "AI" badge in the product's own interface. It disappeared the moment an image was downloaded. The team then embedded C2PA content credentials in every image, and found that none survived: the CDN re-encoded each image to WebP at five widths for `srcset` (chapter 18) and dropped the metadata along the way.

Disclosure has to travel with the content through every system that copies, resizes or edits it, and a reader has to be able to check it.

## How it works

![Diagram: generated asset, then C2PA manifest, then watermark](diagram.svg)

**Content credentials.** A C2PA manifest is a set of signed statements about an asset: who signed it, with what tool, and what was done to it. It is bound to the exact bytes by a hash (a hard binding), so any change to the file breaks it unless the tool that made the change adds a new signed manifest that lists the old one as an ingredient. For generated media the manifest records a digital source type from the IPTC vocabulary: `trainedAlgorithmicMedia` ("Created using Generative AI") or `compositeWithTrainedAlgorithmicMedia` ("Edited using Generative AI"). A manifest can also carry a soft binding, an invisible watermark or a fingerprint, so a copy that lost its metadata can be matched back to the manifest in a store.

**Keeping it on the way out.** `mark` follows 10,000 generated images: 40% are seen only on the product's site, 35% are uploaded to other platforms (40% of which keep metadata), 15% are screenshotted, and 10% are cropped in an editor (30% of which keep credentials).

- **A visible label in the product's own UI**: provenance survives for 39% of images, only those that never leave the site.
- **A C2PA manifest the CDN drops when it resizes**: 0%, even on the site.
- **A manifest the CDN keeps, signing its own resize as a new action**: 57%. Cloudflare Images, for example, has a Preserve Content Credentials setting that does this; with it off, the re-encoded output has no credentials.
- **The same, plus an invisible watermark that finds the manifest again**: 96%, and 90% even after a screenshot.

The watermark is what reaches screenshots and platforms that strip metadata. It needs a lookup service and a detector, and a detector can be wrong in both directions, so treat a watermark match as a pointer to a manifest, then verify that manifest.

**Labeling mixed text.** Images come from one tool; documents come from people and the assistant taking turns. `label` runs 2,000 documents of 12 paragraphs. 60% of paragraphs start as an AI draft, and 70% of those are rewritten by a person (from a few words to all of it). 30% of human paragraphs get an AI polish of 5% to 40% of the text. And 10% of paragraphs that look typed were pasted from another AI tool.

- **Label the whole document if AI touched any of it**: every human paragraph labeled as AI, 573 per 1,000 paragraphs. A label on everything does not say which part is AI.
- **Label each paragraph by who edited it last**: 105 wrong one way, and 234 mostly AI paragraphs unlabeled because a person edited them last, if only to fix a typo.
- **Label each paragraph by its share of AI characters, tracked through every edit**: no human paragraph labeled as AI, and 40 per 1,000 missed, all pasted from a tool the editor could not see.

Tracking authorship per character is the same problem as keeping marks on runs of text in a rich-text editor (chapter 58), and the first challenge builds it. Article 50(4)'s exception for human review fits here: what the law asks for is human review or editorial control, and a person or organization that holds editorial responsibility for publishing it, so record that review as well as the share.

**Showing credentials you receive.** The other side is a marketplace that shows images people upload. `show` takes 10,000 uploads. 25% carry a manifest, of which 4% are signed by an issuer the marketplace does not know, 3% were altered after signing, and 3% are a camera photo's manifest copied onto an AI image. 10% of uploads without a manifest are AI images.

- **Badge any manifest, and say "not AI" unless a manifest claims AI**: 177 badges on altered or copied images, 94 from unknown signers, and 898 AI images presented as not AI.
- **Check the signature and that the manifest matches the file**: no badges on altered or copied images, but the 94 from unknown signers remain.
- **Also check the signer against a trust list**: no bad badges, still 898 AI images called not AI.
- **Also show missing or failed credentials as "unknown"**: none.

Missing credentials say nothing about how an image was made. Most images on the web have none, and stripping them is easy, so the absence must never turn into a claim.

## The code

- [`images`, `MARK`, `recoverable`, `mark`](ai-disclosure-and-content-provenance.ts): whether provenance survives each path out
- [`documents`, `LABEL`, `label`](ai-disclosure-and-content-provenance.ts): labeling text that people and the assistant both wrote
- [`uploads`, `SHOW`, `show`](ai-disclosure-and-content-provenance.ts): what to show for credentials you receive

## Run it

```bash
npx tsx chapters/part-23/118-ai-disclosure-and-content-provenance/demo.ts
npx vitest run 118-ai-disclosure-and-content-provenance
```

<!-- demo-output:start -->
```text
MODEL: a brand studio that generates images and drafts copy, and a marketplace that shows images people upload
[1/3] 10,000 generated images: 40% seen only on the site, 35% uploaded to platforms (40% keep metadata), 15% screenshotted, 10% cropped in an editor (30% keep credentials)
how the image says it was generated                                  on the site  after a platform upload  after a screenshot  after crop and edit  overall
-------------------------------------------------------------------  -----------  -----------------------  ------------------  -------------------  -------
a visible label in the product's own UI                              100%         0%                       0%                  0%                   39%
C2PA manifest embedded; the CDN drops it when it resizes             0%           0%                       0%                  0%                   0%
C2PA manifest; the CDN keeps it and signs its own edits              100%         40%                      0%                  30%                  57%
the same, plus an invisible watermark that finds the manifest again  100%         98%                      90%                 81%                  96%
[2/3] 2,000 documents of 12 paragraphs drafted and edited by people and the assistant
how 'AI-generated' is decided                                              human paragraphs labeled AI, per 1,000  mostly AI paragraphs not labeled, per 1,000  of them pasted from another tool
-------------------------------------------------------------------------  --------------------------------------  -------------------------------------------  --------------------------------
label the whole document if AI touched any of it                           573                                     0                                            0
label each paragraph by who edited it last                                 105                                     234                                          28
label each paragraph by its share of AI characters, tracked through edits  0                                       40                                           40
[3/3] 10,000 uploads to a marketplace; 25% carry content credentials, some broken, copied or signed by an unknown issuer
what the marketplace shows                                  badges on altered or copied images  badges from signers not on the trust list  AI images presented as not AI
----------------------------------------------------------  ----------------------------------  -----------------------------------------  -----------------------------
badge any manifest; say 'not AI' unless one claims AI       177                                 94                                         898
check the signature and that the manifest matches the file  0                                   94                                         898
also check the signer against a trust list                  0                                   0                                          898
also show missing or failed credentials as 'unknown'        0                                   0                                          0

RESULT: a label in the product reached 39% of where the images went; a manifest the CDN dropped reached 0%; keeping it through the CDN reached 57%, and adding a watermark that finds the manifest again reached 96%, 90% even after screenshots
        labeling whole documents marked 573 human paragraphs per 1,000 as AI; labeling by last editor got 105 wrong one way and 234 the other; tracking each paragraph's share of AI characters got 0 wrong one way and missed 40, every one pasted from a tool it could not see
        badging any manifest showed 177 badges on altered or copied images and called 898 AI images not AI; validating and checking a trust list removed the bad badges, and showing missing credentials as unknown brought AI images called not AI from 898 to 0
```
<!-- demo-output:end -->

## Trade-offs

Signing every image needs a signing certificate, key management and a service in the path of every generation; every transform after that (resizing, format changes, crops in your own editor) has to sign again or the chain breaks. Watermarks survive more, but they cost a detector, a manifest store and a policy for false matches, and there is no single standard one: C2PA lists approved watermark and fingerprint algorithms from many vendors, each with its own detector. Per-character authorship tracking costs storage on every document and code in every editing path, including paste, import and undo; it still cannot see text pasted from outside, so a "how was this written" question at publish time is a reasonable complement. Labels have a cost of their own: a label on everything tells readers nothing, and a label on nothing hides what the law asks you to disclose. On the receiving side, a trust list is a decision about whom you believe, and it needs an owner. The EU's voluntary Code of Practice on transparency of AI-generated content, published in June 2026, describes how signatories intend to meet Article 50; read it with your own legal advice, since this chapter models only the engineering.

**Model limits:** each image takes one path; metadata survival on platforms and editors is a flat rate; the watermark survives each path at a fixed rate and has no false matches; paragraphs are 600 characters and are edited once; pasted text is invisible to the editor; manifests are either valid, broken, copied or from an unknown signer, never several at once.

## How it's done in production

- [EU AI Act Article 50](https://artificialintelligenceact.eu/article/50/): transparency obligations for providers and deployers
- [EU Code of Practice on transparency of AI-generated content](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content): marking, detection and labeling
- [C2PA technical specification](https://spec.c2pa.org/specifications/specifications/2.5/index.html): manifests, hard and soft bindings, ingredients and validation
- [IPTC digital source type vocabulary](https://cv.iptc.org/newscodes/digitalsourcetype/): `trainedAlgorithmicMedia` and related terms
- [Content Authenticity Initiative open-source SDK](https://opensource.contentauthenticity.org/docs/introduction): reading, signing and verifying manifests
- [Cloudflare Images: preserve Content Credentials](https://developers.cloudflare.com/images/optimization/preserve-content-credentials/): keeping credentials through CDN transforms
- [Google DeepMind SynthID](https://deepmind.google/models/synthid/): an invisible watermark for generated media

## Interview angle

1. What does Article 50 of the EU AI Act ask of a product that generates images? *Hint:* Machine-readable marking of the output, applying from 2 August 2026; deployers disclose deep fakes. *Follow-up:* What is the exception for text?
2. Why did embedding a C2PA manifest reach 0% of images? *Hint:* The CDN re-encoded every image and dropped it. *Follow-up:* What should the CDN do instead?
3. What does a watermark add to a manifest? *Hint:* It survives screenshots and stripping (96% overall), and points back to the manifest. *Follow-up:* Why verify the manifest instead of trusting the watermark?
4. How would you label a document written by a person and an assistant together? *Hint:* Track authorship per character through every edit and label by share: no human paragraph mislabeled. *Follow-up:* What can it not see?
5. Why not label by last editor? *Hint:* Any later human edit, even a typo fix, hides an AI paragraph: 234 per 1,000 missed. *Follow-up:* Where else does "last writer" mislead?
6. What must a site check before it shows a content-credentials badge? *Hint:* The signature, the hash binding to this file, and the signer against a trust list. *Follow-up:* Who owns the trust list?
7. What should an image with no credentials show? *Hint:* Unknown; showing "not AI" for missing or failed credentials called 898 AI images not AI. *Follow-up:* How would you explain "unknown" to a buyer?
8. Where does disclosure belong in the interface? *Hint:* Next to the content, in text as well as an icon, and in the exported file. *Follow-up:* How would a screen reader user find it?

## Red flags

- An "AI" badge that exists only in your own UI
- An image pipeline that strips metadata on every resize
- "AI-assisted" on every document, or on none
- Authorship decided by who edited last
- Badges for any manifest without checking signature, hash and signer
- "No AI detected" shown for images without credentials
- A watermark match treated as proof

## Challenges

1. **`createAttributedText`**: text where every character remembers whether `"ai"` or `"human"` wrote it. `insert(at, text, by)`, `remove(at, n)` and `length()`, with a `RangeError` for positions outside the text or an unknown author. `spans()` returns runs of one author with neighbours merged. `paragraphs()` splits on blank lines (`"\n\n"`) and returns each paragraph's `text`, its `aiShare` (rounded to two decimals, 0 for an empty paragraph) and a `label`: `AI-generated` from 0.5, `AI-assisted` above 0, otherwise empty.
2. **`credentialBadge`**: given `{ hash, manifest? }` and a trust list, return `none` when there is no manifest, `invalid` when the signature fails or the manifest's bound hash differs from the file's, `untrusted` (with the signer) when the signer is not on the list, and otherwise `verified` with the signer and a label from the IPTC digital source type URI: `Created with AI`, `Edited with AI`, `Captured with a camera`, or `Source not stated` for anything else, including a bare term without the URI.

```bash
npx vitest run --config vitest.challenges.config.ts 118-ai-disclosure-and-content-provenance
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/118-ai-disclosure-and-content-provenance).

## Go further

- [Chapter 90](../../part-20/90-generative-ui/) (generative UI): where generated content enters the interface
- [Chapter 18](../../part-04/18-images-and-cls/) (images and CLS): the responsive image pipeline that has to keep credentials
- [Chapter 81](../../part-18/81-cdn-and-edge-architecture/) (CDN and edge architecture): transforms at the edge
- [Chapter 58](../../part-15/58-rich-text-document-model/) (rich-text document model): the document structure that per-character authorship lives in
- [Chapter 117](../117-running-generated-code-safely/) (running generated code safely): the other kind of generated output
