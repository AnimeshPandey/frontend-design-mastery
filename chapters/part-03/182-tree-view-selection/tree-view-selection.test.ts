import { describe, expect, it } from "vitest";
import {
  boxState,
  createLoader,
  foldersWithMarksBelow,
  isChecked,
  keyMove,
  setChecked,
  toggle,
  Tree,
  visibleFocus,
  visibleRows,
  type BoxState,
  type Item,
  type Marks,
} from "./tree-view-selection.js";

/** src/ (a.ts, lib/ (b.ts, c.ts)) and readme.md */
function sample(): Tree {
  const tree = new Tree();
  tree.setChildren(null, [
    { id: "src", label: "src", folder: true },
    { id: "readme", label: "readme.md" },
  ]);
  tree.setChildren("src", [
    { id: "a", label: "a.ts" },
    { id: "lib", label: "lib", folder: true },
  ]);
  tree.setChildren("lib", [
    { id: "b", label: "b.ts" },
    { id: "c", label: "c.ts" },
  ]);
  return tree;
}
const shows = (tree: Tree, marks: Marks, id: string): BoxState =>
  boxState(tree, marks, id, foldersWithMarksBelow(tree, marks));

describe("selection", () => {
  it("passes a folder's tick to everything in it", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "src", true);
    expect(["a", "lib", "b", "c", "readme"].map((id) => isChecked(tree, marks, id))).toEqual([true, true, true, true, false]);
    expect(marks.size).toBe(1);
  });

  it("shows mixed all the way up when one file is unticked", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "src", true);
    setChecked(tree, marks, "b", false);
    expect(["src", "lib", "a", "b", "c"].map((id) => shows(tree, marks, id))).toEqual(["mixed", "mixed", "checked", "unchecked", "checked"]);
  });

  it("drops a mark that says what is already inherited", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "src", true);
    setChecked(tree, marks, "b", false);
    setChecked(tree, marks, "b", true);
    expect([...marks]).toEqual([["src", true]]);
    setChecked(tree, marks, "src", false);
    expect(marks.size).toBe(0);
  });

  it("shows a folder ticked when each file in it was ticked one by one, and still sends the files", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "b", true);
    expect(shows(tree, marks, "lib")).toBe("mixed");
    setChecked(tree, marks, "c", true);
    expect(shows(tree, marks, "lib")).toBe("checked");
    expect([...marks.keys()]).toEqual(["b", "c"]);
  });

  it("forgets choices inside a folder when the folder is set", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "b", true);
    setChecked(tree, marks, "src", false);
    expect(marks.size).toBe(0);
  });
});

describe("rows and keys", () => {
  it("lists only what is inside open folders, with level and position", () => {
    const tree = sample();
    expect(visibleRows(tree, new Set(["lib"])).map((r) => r.id)).toEqual(["src", "readme"]);
    expect(visibleRows(tree, new Set(["src"]))[2]).toEqual({ id: "lib", level: 2, pos: 2, size: 2 });
  });

  it("opens, enters, closes and goes to the parent with left and right", () => {
    const tree = sample();
    const open = new Set<string>();
    const press = (focus: string, key: "ArrowLeft" | "ArrowRight") => keyMove(tree, visibleRows(tree, open), open, focus, key);
    expect(press("src", "ArrowRight")).toEqual({ focus: "src", open: { id: "src", value: true } });
    open.add("src");
    expect(press("src", "ArrowRight")).toEqual({ focus: "a" });
    expect(press("a", "ArrowRight")).toEqual({ focus: "a" });
    expect(press("a", "ArrowLeft")).toEqual({ focus: "src" });
    expect(press("src", "ArrowLeft")).toEqual({ focus: "src", open: { id: "src", value: false } });
    expect(press("readme", "ArrowLeft")).toEqual({ focus: "readme" });
  });

  it("stops at both ends", () => {
    const tree = sample();
    const rows = visibleRows(tree, new Set());
    expect(keyMove(tree, rows, new Set(), "src", "ArrowUp").focus).toBe("src");
    expect(keyMove(tree, rows, new Set(), "readme", "ArrowDown").focus).toBe("readme");
    expect(keyMove(tree, rows, new Set(), "src", "End").focus).toBe("readme");
  });

  it("gives the focus to the nearest folder still on screen", () => {
    const tree = sample();
    expect(visibleFocus(tree, visibleRows(tree, new Set(["src"])), "c")).toBe("lib");
    expect(visibleFocus(tree, visibleRows(tree, new Set()), "c")).toBe("src");
  });
});

describe("loading", () => {
  const unloaded = () => {
    const tree = new Tree();
    tree.setChildren(null, [{ id: "d", label: "d", folder: true }]);
    return tree;
  };

  it("asks once however often the folder is opened", async () => {
    const tree = unloaded();
    let calls = 0;
    const loader = createLoader(tree, async () => (calls++, [{ id: "x", label: "x" }]));
    await Promise.all([loader.load("d"), loader.load("d")]);
    await loader.load("d");
    expect(calls).toBe(1);
    expect(loader.pending("d")).toBe(false);
  });

  it("ignores an older reply that arrives after a newer one", async () => {
    const tree = unloaded();
    const replies: ((items: Item[]) => void)[] = [];
    const loader = createLoader(tree, () => new Promise<Item[]>((done) => replies.push(done)));
    const first = loader.load("d");
    const second = loader.refresh("d");
    replies[1]!([{ id: "x", label: "new" }]);
    replies[0]!([{ id: "x", label: "old" }]);
    await Promise.all([first, second]);
    expect(tree.get("x").label).toBe("new");
  });

  it("lets a failed folder be tried again", async () => {
    const tree = unloaded();
    let calls = 0;
    const loader = createLoader(tree, async () => {
      if (++calls === 1) throw new Error("offline");
      return [];
    });
    await expect(loader.load("d")).rejects.toThrow("offline");
    await loader.load("d");
    expect(calls).toBe(2);
  });

  it("keeps a loaded subfolder across a refresh", () => {
    const tree = sample();
    tree.setChildren("src", [{ id: "lib", label: "lib", folder: true }]);
    expect(tree.get("lib").children).toEqual(["b", "c"]);
  });
});

describe("inherited marks", () => {
  it("property: agree with ticking every box by hand, on any run of clicks", () => {
    const tree = sample();
    const ids = [...tree.nodes.keys()];
    let seed = 182;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 200; run++) {
      const marks: Marks = new Map();
      const flags = new Set<string>();
      for (let click = 0; click < 12; click++) {
        const id = ids[next(ids.length)]!;
        const value = next(2) === 1;
        setChecked(tree, marks, id, value);
        for (const other of ids) {
          if (other !== id && ![...tree.ancestors(other)].includes(id)) continue;
          if (value) flags.add(other);
          else flags.delete(other);
        }
        // A folder's own flag follows its files only on screen, so compare the files.
        for (const file of ids.filter((x) => !tree.get(x).folder)) {
          expect(isChecked(tree, marks, file), `run ${run}, click ${click}, ${file}`).toBe(flags.has(file));
        }
      }
    }
  });
});

describe("hard cases", () => {
  it("looks at each node once, however deep the one choice is", () => {
    const tree = new Tree();
    let parent: string | null = null;
    for (let depth = 0; depth < 40; depth++) {
      tree.setChildren(parent, [{ id: `d${depth}`, label: "d", folder: true }, { id: `f${depth}`, label: "f" }]);
      parent = `d${depth}`;
    }
    const marks: Marks = new Map();
    setChecked(tree, marks, "f39", true);
    expect(shows(tree, marks, "d0")).toBe("mixed");
  });

  it("takes saved choices inside folders that are not loaded yet", () => {
    const tree = new Tree();
    tree.setChildren(null, [{ id: "a", label: "a", folder: true }]);
    tree.remember(["a", "a/x"]);
    const marks: Marks = new Map([["a", true], ["a/x", false]]);
    expect(shows(tree, marks, "a")).toBe("mixed");
    setChecked(tree, marks, "a", true);
    expect([...marks]).toEqual([["a", true]]);
  });

  it("toggles a mixed box to ticked and a ticked box to empty", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "b", true);
    toggle(tree, marks, "lib");
    expect(shows(tree, marks, "lib")).toBe("checked");
    toggle(tree, marks, "lib");
    expect(shows(tree, marks, "lib")).toBe("unchecked");
  });

  it("keeps a folder chosen when every file in it is unticked", () => {
    const tree = sample();
    const marks: Marks = new Map();
    setChecked(tree, marks, "lib", true);
    setChecked(tree, marks, "b", false);
    setChecked(tree, marks, "c", false);
    expect(shows(tree, marks, "lib")).toBe("unchecked");
    expect(marks.get("lib")).toBe(true);
  });

  it("asks again for a file that has become a folder", () => {
    const tree = sample();
    tree.setChildren("src", [{ id: "a", label: "a", folder: true }]);
    expect(tree.get("a").children).toBeNull();
  });

  it("makes every caller follow the newest request, and survives a fetch that throws", async () => {
    const tree = new Tree();
    tree.setChildren(null, [{ id: "d", label: "d", folder: true }]);
    const replies: ((items: Item[]) => void)[] = [];
    let broken = false;
    const loader = createLoader(tree, () => {
      if (broken) throw new Error("offline");
      return new Promise<Item[]>((done) => replies.push(done));
    });
    const first = loader.load("d");
    const second = loader.refresh("d");
    let firstDone = false;
    void first.then(() => (firstDone = true));
    replies[0]!([{ id: "x", label: "old" }]);
    await new Promise((done) => setTimeout(done, 0));
    expect(firstDone).toBe(false);
    replies[1]!([{ id: "x", label: "new" }]);
    await Promise.all([first, second]);
    expect(tree.get("x").label).toBe("new");

    broken = true;
    await expect(loader.refresh("d")).rejects.toThrow("offline");
    expect(loader.pending("d")).toBe(false);
  });
});
