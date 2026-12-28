import { test, expect } from "@playwright/test";
import { randomSheet } from "./random-sheet.js";
import { specificityOf, winner } from "./the-cascade-as-a-function.js";

test("the model agrees with the browser on 400 random style sheets", async ({ page }) => {
  const wrong: string[] = [];
  for (let seed = 1; seed <= 400; seed++) {
    const trial = randomSheet(seed);
    await page.setContent(trial.html);
    const color = await page.evaluate(() => getComputedStyle(document.getElementById("t")!).color);
    const expected = `rgb(${trial.red.get(winner(trial.sheet)!.name)}, 0, 0)`;
    if (color !== expected) wrong.push(`seed ${seed}: browser ${color}, model ${expected}\n${trial.html}`);
  }
  expect(wrong.slice(0, 3), `${wrong.length} of 400 differ`).toEqual([]);
});

/** Each selector must beat one of the same shape with one class less, and lose to one with one class more. */
test("counts specificity as the browser does", async ({ page }) => {
  for (const selector of ["#t", ".a.b", "div:not(#nope)", ":is(.b, #t)", ":where(#t).a", "div:nth-child(1 of .a, #nope)"]) {
    const [ids, classes, types] = specificityOf(selector);
    const rival = (extra: number) => "#t".repeat(ids) + ".a".repeat(classes + extra) + "div".slice(0, types ? 3 : 0);
    const reads = async (first: string, second: string) => {
      await page.setContent(`<style>${first}{color:rgb(1,0,0)} ${second}{color:rgb(2,0,0)}</style><div id="t" class="a b">x</div>`);
      return page.evaluate(() => getComputedStyle(document.getElementById("t")!).color);
    };
    const same = (types ? "div" : "") + "#t".repeat(ids) + ".a".repeat(classes);
    const more = rival(1).replace(/^(.*?)(div)?$/, (_, rest: string, tag?: string) => (tag ?? "") + rest);
    // Equal specificity: the later rule wins, in either order.
    expect(await reads(selector, same || "*"), `${selector} then ${same}`).toBe("rgb(2, 0, 0)");
    expect(await reads(same || "*", selector), `${same} then ${selector}`).toBe("rgb(2, 0, 0)");
    // One more class: it wins even when it comes first.
    expect(await reads(more, selector), `${more} then ${selector}`).toBe("rgb(1, 0, 0)");
  }
});
