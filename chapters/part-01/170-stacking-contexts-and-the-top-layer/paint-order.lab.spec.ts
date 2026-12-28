import { test, expect } from "@playwright/test";
import { randomTree } from "./random-tree.js";
import { paintOrder, type Box } from "./stacking-contexts-and-the-top-layer.js";

function html(box: Box): string {
  const style = [
    `position:${box.position ?? "static"}`,
    box.zIndex === undefined ? "" : `z-index:${box.zIndex}`,
    box.opacity === undefined ? "" : `opacity:${box.opacity}`,
    box.transform ? "transform:translateX(0)" : "",
    box.isolate ? "isolation:isolate" : "",
    box.position === "fixed" || box.position === "sticky" ? "top:auto" : "",
  ].join(";");
  const inner = (box.children ?? []).map(html).join("");
  return `<div class="box" data-name="${box.name}" style="${style}">${inner}</div>`;
}

/** Boxes in the flow are pulled back up, so that siblings sit on top of each other. */
// The model's root is a stacking context, as the html element is.
const page = (root: Box) => `<!doctype html><style>
  body { margin: 0 }
  .box { width: 100px; height: 100px; margin: 0 0 -100px }
</style><div class="box" data-name="root" style="isolation:isolate">${(root.children ?? []).map(html).join("")}</div>`;

test("the model agrees with the browser on 150 random trees", async ({ page: tab }) => {
  for (let seed = 1; seed <= 150; seed++) {
    const tree = randomTree(seed);
    await tab.setContent(page(tree));
    const browser = await tab.evaluate(() =>
      document
        .elementsFromPoint(50, 50)
        .map((el) => (el as HTMLElement).dataset.name)
        .filter(Boolean)
        .reverse(),
    );
    expect(browser, `seed ${seed}: ${page(tree)}`).toEqual(paintOrder(tree));
  }
});

/** The child has z-index -1. It paints above the parent only if the parent is a stacking context. */
const probe = (css: string) => `<!doctype html><style>body{margin:0}div{width:100px;height:100px}</style>
<div style="${css}"><div id="child" style="position:relative;z-index:-1"></div></div>`;

test("what makes a stacking context", async ({ page: tab, browserName }) => {
  const isContext = async (css: string) => {
    await tab.setContent(probe(css));
    return tab.evaluate(() => document.elementsFromPoint(50, 50)[0]!.id === "child");
  };
  expect(await isContext("")).toBe(false);
  for (const css of ["isolation:isolate", "contain:paint", "filter:blur(0px)", "will-change:transform"]) {
    expect(await isContext(css), css).toBe(true);
  }
  // MDN lists container-type. Chromium and Firefox did not make a context for it when this was written.
  if (browserName !== "webkit") expect(await isContext("container-type:inline-size")).toBe(false);
});

test("a modal dialog is above the largest z-index, from inside a lower context", async ({ page: tab }) => {
  await tab.setContent(`<!doctype html><style>body{margin:0}div{width:100px;height:100px}</style>
<div style="position:relative;z-index:0;opacity:.9;margin-bottom:-100px">
  <dialog id="dialog" style="position:fixed;inset:0;margin:0;padding:0;border:0;width:100px;height:100px"></dialog>
</div>
<div style="position:relative;z-index:2147483647"></div>`);
  const top = await tab.evaluate(() => {
    document.querySelector("dialog")!.showModal();
    return document.elementsFromPoint(50, 50)[0]!.id;
  });
  expect(top).toBe("dialog");
});
