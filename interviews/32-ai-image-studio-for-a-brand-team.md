# Interview 32 · Design an AI image studio for a brand team

> 45-minute frontend system design mock. Level: L6. Chapters: 117, 118, 113.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | What is generated, who publishes it, brand rules, disclosure duties, review and approval |
| Estimate | 5 | Generations per day, image sizes and variants, interactive assets, reviewers, model releases |
| API and client model | 5 | Generation jobs, assets with provenance, previews, review and publish endpoints |
| Component tree | 10 | Prompt and brief panel, generation grid, sandboxed preview, review queue, publish and export |
| Deep dives | 15 | Running generated banners safely, provenance through the CDN, releasing model and prompt changes |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. What does it generate? → Campaign images, resized variants for each channel, and small interactive HTML banners.
2. Who uses it? → Brand and marketing teams at large customers, 5 to 200 people per customer.
3. Who publishes? → The customer, on their own site, social channels and ad networks.
4. Do generated images need disclosure? → Yes: customers serve EU audiences, so Article 50 of the EU AI Act applies to them and to us.
5. Which brand rules apply? → Logo use, colours, forbidden words and claims, and people's likeness rules, per customer.
6. Is there review? → Every asset needs one approver before export; regulated customers need two.
7. Which models? → Two image models from vendors behind the model gateway, and one text model for copy and banner code.
8. Can users upload their own images? → Yes, as references and for edits, with their own credentials if they have them.
9. What happens when the vendor updates a model? → We pin versions and release changes ourselves.
10. What is recorded? → Every prompt, model version, reviewer decision and export.

## Client-cost estimate

- **Generations:** 400,000 images a day, 4 candidates per request; 20,000 interactive banners a day.
- **Variants:** each approved image is exported at 6 sizes and 2 formats through the CDN.
- **Review:** about 30,000 approvals a day, each comparing candidates side by side.
- **Previews:** a banner preview runs generated HTML and JavaScript; a few per thousand never finish or misbehave.
- **Model releases:** a vendor update or prompt change every two weeks, each evaluated before rollout.

## API and client model

- `POST /generations` takes the brief, brand kit, references and model choice, and returns a job id; results stream as they finish.
- `GET /assets/{id}` returns the asset, its C2PA manifest summary, its review state and every variant URL.
- `POST /assets/{id}/review` records approve or reject with comments, by reviewer.
- `POST /assets/{id}/exports` creates channel variants and returns signed URLs whose files keep their content credentials.
- `GET /previews/{id}` serves a generated banner from a separate domain with a sandbox and a locked-down CSP.
- Client state: jobs by id, candidates per brief, the selected asset, review state, and which variants exist.

## Component tree

```text
StudioShell (workspace, brand kit, disclosure settings)
  BriefPanel (prompt, references, channel sizes, model)
  GenerationGrid (streamed candidates, compare, regenerate one)
  BannerPreview (iframe on preview domain, sandbox="allow-scripts", heartbeat, host bridge)
  ProvenancePanel (manifest summary, AI label, edits made, signer)
  ReviewQueue (assets awaiting approval, side-by-side, comments)
  ExportDialog (channels, sizes, formats, "keeps content credentials")
```

## Deep dives

- [117 running generated code safely](../chapters/part-23/117-running-generated-code-safely/): inline code and a frame with allow-scripts and allow-same-origin both let all 229 malicious apps read the session, while a separate site with CSP left 30, all by navigating the frame itself; running on the main thread froze the app for 7,249 s and a worker with a 2 s limit stopped all of them; posting in only the rows the user picked sent 1,200 records out against 150,000 with a full-access token. So banner previews run on a separate preview domain in a scripts-only sandbox with `default-src 'none'`, get only the assets they show, and save through a confirmed host bridge.
- [118 AI disclosure and content provenance](../chapters/part-23/118-ai-disclosure-and-content-provenance/): a label in the product reached 39% of where images went, a manifest the CDN dropped reached 0%, keeping it through the CDN reached 57%, and adding a watermark reached 96%; badging any manifest showed 177 badges on altered or copied images, and showing missing credentials as unknown brought AI images called not AI from 898 to 0. So every image is signed at generation, the export pipeline keeps and re-signs credentials at each resize, and uploaded references are verified before the studio shows their source.
- [113 releasing prompt and model changes](../chapters/part-22/113-releasing-prompt-and-model-changes/): looking at 10 examples shipped 163 of 280 harmful changes while 400 examples shipped 22; a generic judge passed 60.0 of every 100 failures and written criteria cut that to 11.3; editing in production let 14 harmful changes hit 983,200 sessions while a 5% canary watching each slice rolled back in 6 hours. So brand-rule checks are written criteria with labelled examples, and each model or prompt change ships to a canary of workspaces first.

## Accessibility and security

Every generated image carries alt text drafted by the model and confirmed by the reviewer, and the AI label is text next to the image, not only an icon. The generation grid announces new candidates politely and works from the keyboard, including compare and select. The banner preview never receives a token: it gets only the assets on screen, and the host bridge checks `event.source`, the `"null"` origin and an allowlist on every message. Uploaded references are untrusted: their text, metadata and credentials are data, and a reference image cannot change the brief or the brand rules.

## Wrap

Run generated banners on a separate domain in a scripts-only sandbox with a worker for heavy code; sign every image and keep credentials through the CDN and export; label AI content in text where it is shown; and release model and prompt changes through evals and a canary. Watch approval rate, time to approve, previews stopped by the watchdog, assets exported with credentials intact, brand-rule failures caught before review, and rollbacks per release.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds the generation grid with streamed candidates and keyboard compare.
- **Senior:** Sandboxes the banner preview on a separate domain and explains each sandbox token.
- **Senior:** Shows the AI label as text next to every generated image and in the export dialog.
- **Staff:** Designs the export pipeline so every variant keeps and re-signs content credentials.
- **Staff:** Designs the host bridge, the heartbeat and the worker watchdog for previews.
- **Staff:** Puts brand-rule checks and model releases behind evals and a canary.
- **Principal:** Sets the disclosure policy per region with legal, and decides where the studio's duty ends and the customer's begins.
- **Principal:** Chooses watermark and signing vendors and owns the trust list for uploaded credentials.
- **Principal:** Plans how generated interactive assets are allowed onto customers' sites and ad networks.

## Red flags

- Generated banner code running in the studio's own page
- A preview iframe with allow-scripts and allow-same-origin on the studio's domain
- An image pipeline that drops credentials on resize
- "No AI" shown for uploads without credentials
- Model updates taken straight from the vendor in production
- Brand checks done by a generic judge prompt with no examples

## Follow-ups

1. How would you let a customer use their own model while keeping provenance?
2. What happens to an approved asset when the brand kit changes?
3. How do you handle a customer who asks to remove the AI label?
4. How would you test that every export variant still verifies?
5. What does the reviewer see when two candidates differ only in a brand-rule violation?
6. What would you launch first: images, variants or interactive banners?
