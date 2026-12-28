import { mulberry32 } from "../../../lib/rng.js";
import { specificityOf, type Declaration, type Sheet } from "./the-cascade-as-a-function.js";

const SELECTORS = [
  "div", ".a", ".a.b", "#t", "section div", "article > .a", ":is(.b, #t)", ":where(#t)",
  "div:not(.zzz)", "div:is(.a, .b)", ".c .b", "div:not(#nope)", "[class]", "section .c div",
];
/** Selectors that still match inside @scope, where each one means "under the scope root". */
const SCOPED = ["div", ".a", ".a.b", "#t", "[class]", "div:is(.a, .b)"];
const SCOPES = [{ root: "section", hops: 2 }, { root: "article", hops: 1 }];
const LAYERS = ["x", "y", "x.inner", "y.deep"];

export interface Trial {
  html: string;
  sheet: Sheet;
  /** The red channel that each declaration sets, so that the winner can be read back. */
  red: Map<string, number>;
}

/** A random style sheet for one element, both as CSS and as the model's input. */
export function randomSheet(seed: number): Trial {
  const rng = mulberry32(seed);
  const pick = <T>(list: readonly T[]) => list[rng.int(0, list.length - 1)]!;
  const red = new Map<string, number>();
  const declarations: Declaration[] = [];
  const layers: string[] = [];
  let css = "";
  let style = "";

  const add = (d: Declaration) => {
    red.set(d.name, declarations.length + 1);
    declarations.push(d);
    return `rgb(${declarations.length}, 0, 0)${d.important ? " !important" : ""}`;
  };

  if (rng.next() < 0.3) {
    const first = [pick(LAYERS), pick(LAYERS)];
    layers.push(...first);
    css += `@layer ${first.join(", ")};\n`;
  }
  const count = rng.int(2, 6);
  for (let i = 0; i < count; i++) {
    const scope = rng.next() < 0.25 ? pick(SCOPES) : undefined;
    const selector = pick(scope ? SCOPED : SELECTORS);
    const layer = rng.next() < 0.5 ? pick(LAYERS) : undefined;
    const color = add({
      name: `d${i}`,
      specificity: specificityOf(selector),
      ...(rng.next() < 0.2 ? { important: true } : {}),
      ...(layer ? { layer } : {}),
      ...(scope ? { hops: scope.hops } : {}),
    });
    let rule = `${selector} { color: ${color} }`;
    if (scope) rule = `@scope (${scope.root}) { ${rule} }`;
    if (layer) {
      rule = `@layer ${layer} { ${rule} }`;
      layers.push(layer);
    }
    css += `${rule}\n`;
  }
  if (rng.next() < 0.15) {
    style = `color: ${add({ name: "inline", inline: true, ...(rng.next() < 0.3 ? { important: true } : {}) })}`;
  }
  if (rng.next() < 0.12) {
    const color = add({ name: "animation", animation: true });
    css += `@keyframes hold { from, to { color: ${color} } }\n#t { animation: hold 100s linear -50s infinite }\n`;
  }

  const html = `<!doctype html><style>\n${css}</style><section><article class="c"><div id="t" class="a b" style="${style}">text</div></article></section>`;
  return { html, sheet: { layers, declarations }, red };
}
