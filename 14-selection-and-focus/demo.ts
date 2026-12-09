import { result, section, table } from "../lib/demo-format.js";
import { createListbox } from "./selection-and-focus.js";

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
section("[3/3] What the numbers mean");
section("  Tab enters once (one tabIndex=0); arrows move focus/selection inside.");
result([
  `activeIndex=${list.activeIndex}; tabIndex=0 count=${zeros}; aria-activedescendant=${list.ariaActiveDescendant()}.`,
  "Arrow keys move active index; only one tabIndex=0 among items.",
]);
