import { describe, expect, it } from "vitest";
import {
  ariaKeys,
  combo,
  createShortcuts,
  isCharacterOnly,
  keyName,
  label,
  parse,
  type Platform,
  type Press,
} from "./keyboard-shortcuts.js";

const key = (k: string, code: string, extra: Partial<Press> = {}): Press => ({ key: k, code, ...extra });
const letter = (l: string, extra: Partial<Press> = {}) => key(l, `Key${l.toUpperCase()}`, extra);

function setup(platform: Platform = "other", chordMs = 1000) {
  let time = 0;
  const shortcuts = createShortcuts({ platform, now: () => time, chordMs });
  return { shortcuts, wait: (ms: number) => (time += ms) };
}

describe("naming a key", () => {
  it("trusts the layout for Latin letters, wherever the key is", () => {
    expect(keyName(key("k", "KeyV", { ctrlKey: true }))).toBe("k"); // Dvorak
    expect(keyName(key("q", "KeyA", { ctrlKey: true }))).toBe("q"); // AZERTY
    expect(keyName(key("'", "KeyQ", { ctrlKey: true }))).toBe("'"); // Dvorak punctuation on a letter key
  });

  it("falls back to the physical key when the character is not ASCII", () => {
    expect(keyName(key("л", "KeyK"))).toBe("k");
    expect(keyName(key("˚", "KeyK", { altKey: true }))).toBe("k");
    expect(keyName(key("Dead", "KeyE", { altKey: true }))).toBe("e");
    expect(keyName(key("ö", "Semicolon"))).toBe("ö");
  });

  it("names nothing for a modifier or an unmodified dead key", () => {
    expect(keyName(key("Shift", "ShiftLeft", { shiftKey: true }))).toBeNull();
    expect(keyName(key("Dead", "BracketLeft"))).toBeNull();
    expect(keyName(key("Dead", "KeyE"))).toBeNull();
  });

  it("keeps Shift for letters and named keys, and drops it for a shifted character", () => {
    expect(combo(key("P", "KeyP", { ctrlKey: true, shiftKey: true }))).toBe("ctrl+shift+p");
    expect(combo(key("Enter", "Enter", { shiftKey: true }))).toBe("shift+enter");
    expect(combo(key("?", "Slash", { shiftKey: true }))).toBe("?");
    expect(combo(key(" ", "Space", { shiftKey: true }))).toBe("shift+space");
  });

  it("writes shortcuts the same way it reads presses", () => {
    expect(parse("Shift+Mod+P", "mac")).toEqual(["meta+shift+p"]);
    expect(parse("Shift+Mod+P", "other")).toEqual(["ctrl+shift+p"]);
    expect(parse("g i", "other")).toEqual(["g", "i"]);
    expect(parse("mod++", "other")).toEqual(["ctrl++"]);
    expect(parse("+", "other")).toEqual(["+"]);
    expect(parse("Control + Option + Esc", "other")).toEqual(["ctrl+alt+escape"]);
    expect(parse("cmd+f12", "other")).toEqual(["meta+f12"]);
  });

  it("refuses what it cannot read instead of binding something else", () => {
    for (const bad of ["", "ctlr+k", "mod+", "mod", "shift", "ctrl+save", "shift+/", "mod+shift+1", "a + b"]) {
      expect(() => parse(bad, "other"), bad).toThrow(/cannot read/);
    }
    const { shortcuts } = setup();
    expect(() => shortcuts.add({ keys: "ctlr+k", command: "search", description: "Search" })).toThrow();
    expect(shortcuts.handle(letter("k"))).toBeNull();
  });
});

describe("keys that belong to typing", () => {
  it("leaves an input method alone, by flag or by keyCode 229", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "enter", command: "send", description: "Send", inTextFields: true });
    expect(shortcuts.handle(key("Enter", "Enter", { isComposing: true }))).toBeNull();
    expect(shortcuts.handle(key("Enter", "Enter", { keyCode: 229 }))).toBeNull();
    expect(shortcuts.handle(key("Enter", "Enter"))).toEqual({ command: "send" });
  });

  it("ignores AltGraph away from the Mac, where the same flag means Option", () => {
    const press = key("å", "KeyA", { altKey: true, altGraph: true });
    for (const platform of ["other", "mac"] as const) {
      const { shortcuts } = setup(platform);
      shortcuts.add({ keys: "alt+a", command: "go", description: "Go" });
      expect(shortcuts.handle(press)).toEqual(platform === "mac" ? { command: "go" } : null);
    }
  });

  it("still answers a real Ctrl+Alt that carries the AltGraph flag", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "ctrl+alt+a", command: "all", description: "All" });
    shortcuts.add({ keys: "ctrl+alt+q", command: "quit", description: "Quit" });
    const held = { ctrlKey: true, altKey: true, altGraph: true };
    expect(shortcuts.handle(letter("a", held))).toEqual({ command: "all" });
    // German AltGr+Q types "@", which is ASCII but still typing.
    expect(shortcuts.handle(key("@", "KeyQ", held))).toBeNull();
    expect(shortcuts.handle(key("Dead", "KeyQ", held))).toBeNull();
  });

  it("fires in a text field only for bindings that ask", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "e", command: "archive", description: "Archive" });
    shortcuts.add({ keys: "mod+k", command: "search", description: "Search", inTextFields: true });
    expect(shortcuts.handle(letter("e", { inTextField: true }))).toBeNull();
    expect(shortcuts.handle(letter("k", { ctrlKey: true, inTextField: true }))).toEqual({ command: "search" });
  });

  it("does not repeat a command while the key is held, unless asked", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "d", command: "delete", description: "Delete" });
    shortcuts.add({ keys: "j", command: "next", description: "Next", repeat: true });
    // Still ours, so the caller keeps calling preventDefault.
    expect(shortcuts.handle(letter("d", { repeat: true }))).toEqual({ held: "delete" });
    expect(shortcuts.handle(letter("j", { repeat: true }))).toEqual({ command: "next" });
  });
});

describe("layers", () => {
  it("lets the innermost layer answer and a modal one block the rest", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "escape", command: "clear", description: "Clear" });
    shortcuts.add({ keys: "x", command: "select", description: "Select" });
    shortcuts.add({ keys: "escape", command: "close", description: "Close", scope: "dialog" });
    const close = shortcuts.pushScope("dialog", { modal: true });
    expect(shortcuts.handle(key("Escape", "Escape"))).toEqual({ command: "close" });
    expect(shortcuts.handle(letter("x"))).toBeNull();
    close();
    expect(shortcuts.handle(key("Escape", "Escape"))).toEqual({ command: "clear" });
    expect(shortcuts.handle(letter("x"))).toEqual({ command: "select" });
  });

  it("removes the right layer when they close out of order", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "a", command: "from panel", description: "A", scope: "panel" });
    shortcuts.add({ keys: "b", command: "from menu", description: "B", scope: "menu" });
    const closePanel = shortcuts.pushScope("panel");
    shortcuts.pushScope("menu");
    closePanel();
    closePanel();
    expect(shortcuts.handle(letter("a"))).toBeNull();
    expect(shortcuts.handle(letter("b"))).toEqual({ command: "from menu" });
  });

  it("refuses two bindings that one press could not tell apart", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "g i", command: "inbox", description: "Inbox" });
    expect(() => shortcuts.add({ keys: "g", command: "group", description: "Group" })).toThrow(/clashes/);
    expect(() => shortcuts.add({ keys: "g i x", command: "more", description: "More" })).toThrow(/clashes/);
    expect(() => shortcuts.add({ keys: "g", command: "group", description: "Group", scope: "editor" })).not.toThrow();
  });

  it("frees the keys when a binding is removed", () => {
    const { shortcuts } = setup();
    const remove = shortcuts.add({ keys: "n", command: "new", description: "New" });
    remove();
    remove();
    expect(shortcuts.handle(letter("n"))).toBeNull();
    expect(() => shortcuts.add({ keys: "n", command: "next", description: "Next" })).not.toThrow();
  });
});

describe("sequences", () => {
  const mail = () => {
    const made = setup();
    made.shortcuts.add({ keys: "g i", command: "inbox", description: "Inbox" });
    made.shortcuts.add({ keys: "s", command: "star", description: "Star" });
    return made;
  };

  it("waits after the first key and finishes on the second", () => {
    const { shortcuts, wait } = mail();
    expect(shortcuts.handle(letter("g"))).toEqual({ pending: "g" });
    wait(999);
    expect(shortcuts.handle(letter("i"))).toEqual({ command: "inbox" });
    expect(shortcuts.handle(letter("i"))).toBeNull();
  });

  it("gives up after the time limit, and reads an unrelated key on its own", () => {
    const { shortcuts, wait } = mail();
    shortcuts.handle(letter("g"));
    wait(1001);
    expect(shortcuts.handle(letter("i"))).toBeNull();
    shortcuts.handle(letter("g"));
    expect(shortcuts.handle(letter("s"))).toEqual({ command: "star" });
  });

  it("is not broken by a modifier pressed on its own", () => {
    const { shortcuts } = mail();
    shortcuts.handle(letter("g"));
    expect(shortcuts.handle(key("Shift", "ShiftLeft", { shiftKey: true }))).toBeNull();
    expect(shortcuts.handle(letter("i"))).toEqual({ command: "inbox" });
  });

  it("survives the first key repeating", () => {
    const { shortcuts } = mail();
    shortcuts.handle(letter("g"));
    expect(shortcuts.handle(letter("g", { repeat: true }))).toEqual({ pending: "g" });
    expect(shortcuts.handle(letter("i"))).toEqual({ command: "inbox" });
  });

  it("is not listed in help when an inner layer takes its first key", () => {
    const { shortcuts } = mail();
    shortcuts.add({ keys: "g", command: "group", description: "Group", scope: "panel" });
    const close = shortcuts.pushScope("panel");
    expect(shortcuts.help().map((h) => h.keys)).toEqual(["G", "S"]);
    close();
    expect(shortcuts.help().map((h) => h.keys)).toEqual(["G then I", "S"]);
  });

  it("is dropped when a layer opens", () => {
    const { shortcuts } = mail();
    shortcuts.handle(letter("g"));
    shortcuts.pushScope("dialog");
    expect(shortcuts.handle(letter("i"))).toBeNull();
  });
});

describe("telling people", () => {
  it("prints each platform's way of writing a shortcut", () => {
    expect(label("mod+shift+p", "mac")).toBe("⇧⌘P");
    expect(label("ctrl+alt+shift+cmd+k", "mac")).toBe("⌃⌥⇧⌘K");
    expect(label("mod+shift+p", "other")).toBe("Ctrl+Shift+P");
    expect(label("escape", "other")).toBe("Esc");
    expect(label("alt+arrowup", "other")).toBe("Alt+ArrowUp");
  });

  it("writes aria-keyshortcuts only for a single step", () => {
    expect(ariaKeys("mod+k", "mac")).toBe("Meta+K");
    expect(ariaKeys("shift+space", "other")).toBe("Shift+Space");
    expect(ariaKeys("escape", "other")).toBe("Escape");
    expect(ariaKeys("mod++", "other")).toBe("Control+Plus");
    expect(ariaKeys("esc", "other")).toBe("Escape");
    expect(ariaKeys("?", "other")).toBeNull();
    expect(ariaKeys("g i", "other")).toBeNull();
  });

  it("can turn character shortcuts off without losing the others", () => {
    const { shortcuts } = setup();
    shortcuts.add({ keys: "?", command: "help", description: "Help" });
    shortcuts.add({ keys: "shift+a", command: "all", description: "All" });
    shortcuts.add({ keys: "mod+k", command: "search", description: "Search" });
    shortcuts.setCharacterKeys(false);
    expect(shortcuts.handle(key("?", "Slash", { shiftKey: true }))).toBeNull();
    expect(shortcuts.handle(key("A", "KeyA", { shiftKey: true }))).toBeNull();
    expect(shortcuts.help().map((h) => h.keys)).toEqual(["Ctrl+K"]);
    expect([["?"], ["shift+a"], ["g", "i"], ["ctrl+k"], ["escape"]].map(isCharacterOnly)).toEqual([true, true, true, false, false]);
  });

  it("property: a press built from any shortcut fires that shortcut and no other", () => {
    const keys = ["a", "k", "z", "enter", "arrowup", "escape"];
    const modifiers = ["", "mod+", "alt+", "shift+", "mod+shift+", "mod+alt+shift+"];
    const all = modifiers.flatMap((m) => keys.map((k) => m + k));
    for (const platform of ["mac", "other"] as const) {
      const { shortcuts } = setup(platform);
      for (const k of all) shortcuts.add({ keys: k, command: k, description: k });
      for (const wanted of all) {
        const parts = parse(wanted, platform)[0]!.split("+");
        const name = parts.pop()!;
        const press: Press = {
          key: name.length === 1 ? (parts.includes("shift") ? name.toUpperCase() : name) : name,
          code: name.length === 1 ? `Key${name.toUpperCase()}` : name,
          ctrlKey: parts.includes("ctrl"),
          metaKey: parts.includes("meta"),
          altKey: parts.includes("alt"),
          shiftKey: parts.includes("shift"),
        };
        expect(shortcuts.handle(press)).toEqual({ command: wanted });
        expect(shortcuts.handle({ ...press, isComposing: true })).toBeNull();
      }
    }
  });
});
