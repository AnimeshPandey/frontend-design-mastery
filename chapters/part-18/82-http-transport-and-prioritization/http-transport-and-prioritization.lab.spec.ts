import { test, expect } from "@playwright/test";

test("lab 82 fetchpriority is reflected on images, scripts and links", async ({ page }) => {
  await page.setContent(`<img id="hero" fetchpriority="high" alt=""><img id="below" fetchpriority="low" alt=""><img id="bad" fetchpriority="urgent" alt=""><link id="pre" rel="preload" as="image" fetchpriority="high">`);
  const r = await page.evaluate(() => {
    const p = (id: string) => (document.getElementById(id) as HTMLImageElement & { fetchPriority?: string }).fetchPriority;
    return {
      supported: "fetchPriority" in HTMLImageElement.prototype && "fetchPriority" in HTMLScriptElement.prototype && "fetchPriority" in HTMLLinkElement.prototype,
      hero: p("hero"),
      below: p("below"),
      bad: p("bad"),
      link: p("pre"),
    };
  });
  expect(r).toEqual({ supported: true, hero: "high", below: "low", bad: "auto", link: "high" });
});
