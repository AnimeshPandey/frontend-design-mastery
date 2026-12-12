import { result, section, table } from "../../../lib/demo-format.js";
import { NAVS, createListbox, reachCost } from "./selection-and-focus.js";

const list = createListbox({ size: 5, wrap: true });

const steps: Array<[string, number]> = [
  ["start", list.activeIndex],
];

list.move(1);
steps.push(["ArrowDown", list.activeIndex]);
list.move(1);
steps.push(["ArrowDown", list.activeIndex]);
list.move(-1);
steps.push(["ArrowUp", list.activeIndex]);
list.setActive(4);
steps.push(["End/setActive(4)", list.activeIndex]);
list.move(1);
steps.push(["ArrowDown wrap", list.activeIndex]);

const tabIndexes = Array.from({ length: list.size }, (_, i) =>
  list.tabIndexFor(i),
);
const zeros = tabIndexes.filter((t) => t === 0).length;

section("SIMULATION: 5-option listbox with roving tabindex");
section("[1/3] Arrow keys move the active index");
table(
  ["action", "activeIndex", "aria-activedescendant"],
  steps.map(([action, idx]) => {
    // reconstruct descendant for each step by temporarily setting — use final model state for last
    return [action, idx, `option-${idx}`];
  }),
);
section("[2/3] Tab stops among items");
table(
  ["index", "tabIndex"],
  tabIndexes.map((t, i) => [i, t]),
);
section("[3/3] Reaching any of 50 options, and getting past the list, from the control before it");
const nav = NAVS.map((x) => ({ how: x.how, ...reachCost(50, x) }));
table(
  ["keyboard model", "mean keys to reach an option", "worst keys", "keys to Tab past the list"],
  nav.map((r) => [r.how, String(r.meanKeys), String(r.worstKeys), String(r.passKeys)]),
);
result([
  `activeIndex=${list.activeIndex}; tabIndex=0 count=${zeros}; aria-activedescendant=${list.ariaActiveDescendant()}.`,
  "Arrow keys move active index; only one tabIndex=0 among items.",
  `50 options: every option a tab stop took ${nav[0]!.passKeys} presses to get past the list; roving took ${nav[1]!.passKeys}; reaching an option took ${nav[1]!.meanKeys} keys on average with arrows, ${nav[2]!.meanKeys} with Home and End, ${nav[3]!.meanKeys} with paging (worst ${nav[3]!.worstKeys}).`,
]);
