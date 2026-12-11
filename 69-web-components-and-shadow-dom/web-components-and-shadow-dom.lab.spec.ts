import { test, expect } from "@playwright/test";

test("lab 69 shadow roots scope styles and queries, and retarget composed events", async ({ page }) => {
  await page.setContent(`<style>p { color: rgb(255, 0, 0) }</style><p id="light">light</p><x-card id="host"></x-card>`);
  const r = await page.evaluate(() => {
    customElements.define(
      "x-card",
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" }).innerHTML = `<style>p { color: rgb(0, 0, 255) }</style><p id="inner">inner</p><button id="b">b</button>`;
        }
      },
    );
    const host = document.getElementById("host")!;
    const root = host.shadowRoot!;
    const seen: string[] = [];
    document.addEventListener("click", (e) => seen.push(`click:${(e.target as Element).id}`));
    document.addEventListener("plain", () => seen.push("plain"));
    document.addEventListener("composed", (e) => seen.push(`composed:${(e.target as Element).id}`));
    (root.getElementById("b") as HTMLButtonElement).click();
    root.getElementById("inner")!.dispatchEvent(new CustomEvent("plain", { bubbles: true }));
    root.getElementById("inner")!.dispatchEvent(new CustomEvent("composed", { bubbles: true, composed: true }));
    return {
      light: getComputedStyle(document.getElementById("light")!).color,
      inner: getComputedStyle(root.getElementById("inner")!).color,
      queryCrossesBoundary: document.querySelector("#inner") !== null,
      seen,
    };
  });
  expect(r).toEqual({ light: "rgb(255, 0, 0)", inner: "rgb(0, 0, 255)", queryCrossesBoundary: false, seen: ["click:host", "composed:host"] });
});
