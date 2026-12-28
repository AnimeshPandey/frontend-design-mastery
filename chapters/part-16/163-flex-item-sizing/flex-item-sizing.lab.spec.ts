import { test, expect, type Page } from "@playwright/test";
import { autoMinimum, resolveLine, type Item } from "./flex-item-sizing.js";
import { mulberry32 } from "../../../lib/rng.js";

/** Builds 1,000 random rows, lays them out in the engine, and returns the rows where the model differs. */
async function mismatches(page: Page, seed: number, grows: number[], shrinks: number[]) {
  const rng = mulberry32(seed);
  const pick = <T>(list: T[]): T => list[rng.int(0, list.length - 1)]!;
  const rows = Array.from({ length: 1000 }, () => ({
    container: 50 + rng.int(0, 900),
    gap: pick([0, 0, 8]),
    items: Array.from({ length: rng.int(1, 5) }, () => ({
      basis: pick([0, 20, 50, 100, 200, 400]) + rng.int(0, 39),
      content: pick([0, 10, 60, 150, 300]),
      grow: pick(grows),
      shrink: pick(shrinks),
      minWidth: pick<number | null>([null, null, 0, 0, 30, 120]),
      max: pick<number | null>([null, null, null, 80, 250]),
    })),
  }));
  await page.setContent("<!doctype html>");
  const measured = await page.evaluate((all) => all.map(({ container, gap, items }) => {
    const row = document.createElement("div");
    row.style.cssText = `display:flex;width:${container}px;column-gap:${gap}px`;
    for (const it of items) {
      const el = document.createElement("div");
      el.style.flex = `${it.grow} ${it.shrink} ${it.basis}px`;
      el.style.minWidth = it.minWidth === null ? "auto" : `${it.minWidth}px`;
      el.style.maxWidth = it.max === null ? "none" : `${it.max}px`;
      const inner = document.createElement("div");
      inner.style.width = `${it.content}px`;
      el.append(inner);
      row.append(el);
    }
    document.body.replaceChildren(row);
    return [...row.children].map((c) => c.getBoundingClientRect().width);
  }), rows);
  return rows.flatMap((row, n) => {
    const items: Item[] = row.items.map((it, i) => ({
      name: `i${i}`, basis: it.basis, grow: it.grow, shrink: it.shrink, max: it.max ?? undefined,
      min: it.minWidth ?? autoMinimum(it.content, undefined, it.max ?? undefined),
    }));
    const model = resolveLine(items, row.container, row.gap).sizes;
    const browser = measured[n]!;
    return model.some((size, i) => Math.abs(size - browser[i]!) > 0.1) ? [{ n, row, model, browser }] : [];
  });
}

test("lab 163 whole number factors: the model matches the engine", async ({ page }) => {
  const wrong = await mismatches(page, 1630, [0, 0, 1, 1, 2, 5], [0, 1, 1, 1, 3]);
  expect(wrong.slice(0, 5)).toEqual([]);
});

test("lab 163 factors below 1: Chromium and Firefox match, WebKit is reported", async ({ page, browserName }) => {
  const wrong = await mismatches(page, 163, [0, 0, 1, 1, 2, 5, 0.2, 0.5], [0, 1, 1, 1, 3, 0.3]);
  console.log("lab 163", browserName, "rows that differ with fractional factors:", wrong.length, "of 1000");
  // WebKit works out the space for factors that add up to less than 1 differently from the specification.
  if (browserName !== "webkit") expect(wrong.slice(0, 5)).toEqual([]);
});
