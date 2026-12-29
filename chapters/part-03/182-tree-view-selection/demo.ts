import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import {
  boxState,
  createLoader,
  foldersWithMarksBelow,
  isChecked,
  keyMove,
  setChecked,
  Tree,
  visibleFocus,
  visibleRows,
  type Item,
  type Marks,
} from "./tree-view-selection.js";

const files = (prefix: string, n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}/f${i}`, label: `file-${i}` }));
const folders = (prefix: string, n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}/d${i}`, label: `dir-${i}`, folder: true }));

/** 10 folders of 10 folders of 100 files. */
function bigTree(): Tree {
  const tree = new Tree();
  tree.setChildren(null, folders("", 10));
  for (const a of tree.roots) {
    tree.setChildren(a, folders(a, 10));
    for (const b of tree.get(a).children!) tree.setChildren(b, files(b, 100));
  }
  return tree;
}
const allFiles = (tree: Tree): string[] => [...tree.nodes.values()].filter((n) => !n.folder).map((n) => n.id);

section("MODEL: a file tree whose folders are fetched when they are opened");

section("[1/5] Tick a folder, then open it and see 20 files arrive");
const lazy = new Tree();
lazy.setChildren(null, folders("", 1));
const folder = lazy.roots[0]!;
const boxes = new Set([folder]); // one stored flag per box
const marks: Marks = new Map();
setChecked(lazy, marks, folder, true);
lazy.setChildren(folder, files(folder, 20));
const arrived = lazy.get(folder).children!;
const uncopied = arrived.filter((id) => boxes.has(id)).length;
// The fix for a flag per box: copy the folder's flag to each child as it arrives, at every load.
for (const id of arrived) if (boxes.has(folder)) boxes.add(id);
table(
  ["what is stored", "new files shown ticked"],
  [
    ["a flag per box", `${uncopied} of 20`],
    ["a flag per box, copied on load", `${arrived.filter((id) => boxes.has(id)).length} of 20`],
    ["marks, inherited", `${arrived.filter((id) => isChecked(lazy, marks, id)).length} of 20`],
  ],
);

section("[2/5] Tick all 10 top folders, then untick one file: what goes to the server");
const big = bigTree();
const choice: Marks = new Map();
for (const root of big.roots) setChecked(big, choice, root, true);
const one = allFiles(big)[4321]!;
setChecked(big, choice, one, false);
const ticked = allFiles(big).filter((id) => isChecked(big, choice, id)).length;
/** The other common payload: a fully ticked folder as one id, the rest one by one. */
const whole = (id: string): boolean => {
  const { folder: isFolder, children } = big.get(id);
  return isFolder ? children!.every(whole) : isChecked(big, choice, id);
};
const compact = (id: string): number =>
  whole(id) ? 1 : (big.get(id).children ?? []).reduce((sum, child) => sum + compact(child), 0);
const grouped = big.roots.reduce((sum, id) => sum + compact(id), 0);
table(
  ["payload", "entries"],
  [
    ["id of every ticked file", ticked],
    ["whole folders, then single files", grouped],
    ["marks", choice.size],
  ],
);

section("[3/5] Looks at nodes to draw the 10 top boxes of that tree");
let walked = 0;
const walk = (id: string): void => {
  walked++;
  for (const child of big.get(id).children!) walk(child);
};
big.roots.forEach(walk);
let looked = 0;
const counting = new Proxy(big, {
  get(target, prop) {
    if (prop === "get") return (id: string) => (looked++, target.get(id));
    const value = Reflect.get(target, prop) as unknown;
    return typeof value === "function" ? value.bind(counting) : value;
  },
});
const below = foldersWithMarksBelow(counting, choice);
const states = big.roots.map((id) => boxState(counting, choice, id, below));
table(
  ["how the state is found", "node lookups"],
  [
    ["walk every node under each box", walked],
    ["only folders holding a mark", looked],
  ],
);

section("[4/5] Focus is on a file two levels down and its top folder is closed");
const open = new Set([big.roots[1]!, `${big.roots[1]}/d0`]);
const before = visibleRows(big, open);
const focused = `${big.roots[1]}/d0/f5`;
const index = before.findIndex((r) => r.id === focused);
open.delete(big.roots[1]!);
const after = visibleRows(big, open);
const byIndex = after[Math.min(index, after.length - 1)]!.id;
const byId = visibleFocus(big, after, focused);
table(
  ["focus kept as", "lands on"],
  [
    [`row number ${index}`, byIndex],
    ["node id", byId],
  ],
);
const left = keyMove(big, after, open, byId, "ArrowDown").focus;

section("[5/5] A refresh is sent while the first fetch is still on the way");
const clock = fakeClock();
const replies = [
  { after: 300, label: "old-name" },
  { after: 100, label: "new-name" },
];
let sent = 0;
const server = (id: string): Promise<Item[]> => {
  const reply = replies[sent++]!;
  return new Promise((done) => clock.setTimeout(() => done([{ id: `${id}/x`, label: reply.label }]), reply.after));
};
async function race(guarded: boolean): Promise<string> {
  sent = 0;
  const tree = new Tree();
  tree.setChildren(null, folders("", 1));
  const id = tree.roots[0]!;
  const loader = createLoader(tree, server);
  const unguarded = () => server(id).then((items) => tree.setChildren(id, items));
  const first = guarded ? loader.load(id) : unguarded();
  const second = guarded ? loader.refresh(id) : unguarded();
  clock.advance(400);
  await Promise.all([first, second]);
  return tree.get(tree.get(id).children![0]!).label;
}
const naive = await race(false);
const guarded = await race(true);
table(
  ["replies applied", "the folder shows"],
  [
    ["every reply", naive],
    ["only the newest request", guarded],
  ],
);

result([
  `after a lazy load a flag per box that is not copied showed ${uncopied} of 20 files ticked; marks showed 20 of 20.`,
  `${ticked} ticked files are ${grouped} entries by folder and ${choice.size} marks; the boxes read ${[...new Set(states)].join(" and ")}.`,
  `drawing the top boxes took ${looked} lookups with marks against ${walked} by walking the tree.`,
  `after closing a folder a row number lands on ${byIndex} and the node id on ${byId}; Down then goes to ${left}.`,
  `without a version check the late reply put ${naive} back; with it the folder keeps ${guarded}.`,
]);
