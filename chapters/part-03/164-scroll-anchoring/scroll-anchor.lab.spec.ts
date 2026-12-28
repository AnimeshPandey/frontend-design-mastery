import { test, expect, type Page } from "@playwright/test";

type Change = "none" | "off" | "write back" | "replace" | "add delta" | "set absolute" | "row rect";

/** 40 rows of 40 px in a 200 px box. Five rows are added above, then the code under test runs. */
async function topRow(page: Page, scrollTop: number, change: Change) {
  await page.setContent('<!doctype html><style>body{margin:0}#box{height:200px;overflow:auto;position:relative}.r{height:40px}</style><div id="box"></div>');
  return page.evaluate(async ({ scrollTop, change }) => {
    const box = document.getElementById("box")!;
    const row = (text: string) => Object.assign(document.createElement("div"), { className: "r", textContent: text });
    const old = Array.from({ length: 40 }, (_, i) => `m${i}`);
    const added = Array.from({ length: 5 }, (_, i) => `new${i}`);
    if (change === "off") box.style.overflowAnchor = "none";
    box.append(...old.map(row));
    box.scrollTop = scrollTop;
    const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await frame();
    const top = () => [...box.children].find((el) => el.getBoundingClientRect().bottom > box.getBoundingClientRect().top + 1)!;
    const anchor = top().textContent!;
    const offset = top().getBoundingClientRect().top - box.getBoundingClientRect().top;
    const saved = box.scrollTop;
    const height = box.scrollHeight;
    if (change === "replace") box.replaceChildren(...[...added, ...old].map(row));
    else box.prepend(...added.map(row));
    if (change === "write back") box.scrollTop = saved;
    if (change === "add delta") box.scrollTop += box.scrollHeight - height;
    if (change === "set absolute") box.scrollTop = saved + (box.scrollHeight - height);
    if (change === "row rect") {
      const same = [...box.children].find((el) => el.textContent === anchor)!;
      box.scrollTop += same.getBoundingClientRect().top - box.getBoundingClientRect().top - offset;
    }
    await frame();
    return top().textContent!;
  }, { scrollTop, change });
}

test("lab 164: what every engine does with rows added above the reader", async ({ page }) => {
  expect(await topRow(page, 400, "off")).toBe("m5");
  expect(await topRow(page, 400, "write back")).toBe("m5");
  expect(await topRow(page, 400, "set absolute")).toBe("m10");
  expect(await topRow(page, 400, "row rect")).toBe("m10");
  expect(await topRow(page, 0, "row rect")).toBe("m0");
});

test("lab 164: native scroll anchoring in Chromium and Firefox, WebKit is reported", async ({ page, browserName }) => {
  const seen = {
    midList: await topRow(page, 400, "none"),
    atTheTop: await topRow(page, 0, "none"),
    onePixelDown: await topRow(page, 1, "none"),
    rowsReplaced: await topRow(page, 400, "replace"),
    deltaAdded: await topRow(page, 400, "add delta"),
  };
  console.log("lab 164", browserName, JSON.stringify(seen));
  // Safari gained overflow-anchor in version 27, so WebKit builds differ.
  if (browserName === "webkit") return;
  // The browser has already moved by the time `+=` reads scrollTop, so the correction lands twice.
  expect(seen).toEqual({ midList: "m10", atTheTop: "new0", onePixelDown: "m0", rowsReplaced: "m5", deltaAdded: "m15" });
});
