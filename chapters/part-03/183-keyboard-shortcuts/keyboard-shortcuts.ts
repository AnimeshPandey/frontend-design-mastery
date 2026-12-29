/**
 * Keyboard shortcuts as data: what was pressed, which layer answers, and when a
 * key belongs to typing instead. Nothing here touches the DOM.
 */

import { realClock } from "../../../lib/clock.js";

/** The parts of a KeyboardEvent that decide anything. */
export type Press = {
  /** What the layout produced: "k", "л", "?", "Enter", "Dead". */
  key: string;
  /** Which physical key it was: "KeyK". */
  code: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /** event.getModifierState("AltGraph") */
  altGraph?: boolean;
  isComposing?: boolean;
  /** Read for one value only: 229, a key the input method is handling. */
  keyCode?: number;
  repeat?: boolean;
  /** The target is an input, a textarea or editable content. */
  inTextField?: boolean;
};

export type Platform = "mac" | "other";

const MODIFIERS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"]);
const PRINTABLE_ASCII = /^[\x20-\x7e]$/;

/** The name a shortcut is written with, or null when the press names nothing. */
export function keyName(press: Press): string | null {
  const physical = /^Key([A-Z])$/.exec(press.code)?.[1]?.toLowerCase();
  const modified = press.ctrlKey || press.metaKey || press.altKey;
  // Another script (Cyrillic, Greek), or a character made with Option on a Mac:
  // what the layout produced names no Latin shortcut, so use the physical key.
  const unusable = press.key.length === 1 ? !PRINTABLE_ASCII.test(press.key) : press.key === "Dead" && modified;
  if (physical && unusable) return physical;
  if (press.key === "Dead" || MODIFIERS.has(press.key)) return null;
  if (press.key === " " || press.key === "\u00a0") return "space";
  return press.key.toLowerCase();
}

/**
 * AltGr types characters, and Windows reports Ctrl and Alt with it. Firefox on
 * Windows also sets the AltGraph flag for a real Ctrl+Alt, so the flag alone is
 * not enough: a plain letter or a named key was not composed by AltGr. On a Mac
 * the flag means Option, which shortcuts do use.
 */
export function typedWithAltGr(press: Press, platform: Platform): boolean {
  if (!press.altGraph || platform === "mac") return false;
  return press.key === "Dead" || (press.key.length === 1 && !/^[a-z]$/i.test(press.key));
}

/** One step of a shortcut in a fixed order: ctrl+meta+alt+shift+key. */
export function combo(press: Press): string | null {
  const key = keyName(press);
  if (key === null) return null;
  const parts: string[] = [];
  if (press.ctrlKey) parts.push("ctrl");
  if (press.metaKey) parts.push("meta");
  if (press.altKey) parts.push("alt");
  // Shift turns "/" into "?". There it is part of the character, not of the shortcut.
  if (press.shiftKey && (key.length > 1 || /^[a-z]$/.test(key))) parts.push("shift");
  parts.push(key);
  return parts.join("+");
}

/** Named keys as KeyboardEvent.key spells them. parse() and combo() work in lower case. */
const NAMED = new Map(
  ["Enter", "Escape", "Tab", "Space", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].map((name) => [name.toLowerCase(), name]),
);
const ORDER = ["ctrl", "meta", "alt", "shift"];
const ALIASES: Record<string, string> = { control: "ctrl", cmd: "meta", command: "meta", option: "alt", esc: "escape" };

/**
 * "mod+shift+p" or "g i" into steps written the way combo() writes them. It
 * throws on what it cannot read: a dropped modifier would bind a bare letter.
 */
export function parse(keys: string, platform: Platform): string[] {
  const refuse = (why: string): never => {
    throw new Error(`cannot read "${keys}": ${why}`);
  };
  return keys
    .trim()
    .replace(/(\S)\s*\+\s*(?=\S)/g, "$1+")
    .split(/\s+/)
    .map((step) => {
      // A "+" at the very end is the plus key, not a separator.
      const parts = step.toLowerCase().split(/\+(?!$)/).map((part) => ALIASES[part] ?? part);
      const key = parts.pop()!;
      const mods = new Set(parts.map((m) => (m === "mod" ? (platform === "mac" ? "meta" : "ctrl") : m)));
      for (const m of mods) if (!ORDER.includes(m)) refuse(`"${m}" is not a modifier`);
      if (!key || key === "mod" || ORDER.includes(key)) refuse("a step needs a key");
      if (key.length > 1 && !NAMED.has(key) && !/^f([1-9]|1\d|2[0-4])$/.test(key)) refuse(`"${key}" is not a key`);
      // Shift+/ arrives as "?", so a shortcut written this way would never fire.
      if (mods.has("shift") && key.length === 1 && !/^[a-z]$/.test(key)) refuse('write the character Shift makes, such as "?"');
      return [...ORDER.filter((m) => mods.has(m)), key].join("+");
    });
}

/** A shortcut made of characters alone, the kind WCAG 2.1.4 is about. */
export function isCharacterOnly(steps: string[]): boolean {
  return steps.every((step) => step.replace(/^shift\+(?=.)/, "").length === 1);
}

const MAC_SIGNS: Record<string, string> = { ctrl: "⌃", meta: "⌘", alt: "⌥", shift: "⇧" };
/** The order Apple asks for: Control, Option, Shift, Command. */
const MAC_ORDER = ["ctrl", "alt", "shift", "meta"];
const WORDS: Record<string, string> = { ctrl: "Ctrl", meta: "Meta", alt: "Alt", shift: "Shift" };
const ARIA_MODIFIERS: Record<string, string> = { ctrl: "Control", meta: "Meta", alt: "Alt", shift: "Shift" };
/** Characters a US keyboard makes with Shift. Which keys make them depends on the layout. */
const SHIFTED = /^[~!@#$%^&*()_{}|:"<>?]$/;
const spelled = (key: string) => NAMED.get(key) ?? key.charAt(0).toUpperCase() + key.slice(1);
const split = (step: string) => step.split(/\+(?!$)/);

/** What to print beside a menu item. */
export function label(keys: string, platform: Platform): string {
  return parse(keys, platform)
    .map((step) => {
      const parts = split(step);
      const name = parts.pop()!;
      const key = name === "escape" ? "Esc" : spelled(name);
      if (platform !== "mac") return [...parts.map((m) => WORDS[m]), key].join("+");
      return MAC_ORDER.filter((m) => parts.includes(m)).map((m) => MAC_SIGNS[m]).join("") + key;
    })
    .join(" then ");
}

/**
 * The value for aria-keyshortcuts, or null when it cannot be written. A space in
 * the attribute separates alternatives, which rules out a sequence such as
 * "g i". The attribute names keys, so a character such as "?" is left out.
 */
export function ariaKeys(keys: string, platform: Platform): string | null {
  const steps = parse(keys, platform);
  if (steps.length !== 1) return null;
  const parts = split(steps[0]!);
  const name = parts.pop()!;
  if (SHIFTED.test(name)) return null;
  const key = name === "+" ? "Plus" : spelled(name);
  return [...parts.map((m) => ARIA_MODIFIERS[m]), key].join("+");
}

export type Binding = {
  /** "mod+k", "?", "g i". */
  keys: string;
  command: string;
  description: string;
  /** Which layer it belongs to. The default is "global". */
  scope?: string;
  /** Also fire while the person is typing in a field. */
  inTextFields?: boolean;
  /** Fire again while the key is held down. */
  repeat?: boolean;
};

export type Outcome =
  /** Run it, and call preventDefault. */
  | { command: string }
  /** The first key of a sequence. Show it, and call preventDefault. */
  | { pending: string }
  /** The key of a command is still down. Do nothing, and call preventDefault. */
  | { held: string }
  /** Not ours: leave the key to the browser. */
  | null;

type Stored = Binding & { steps: string[] };

export function createShortcuts(options: { platform: Platform; now?: () => number; chordMs?: number }) {
  const { platform, now = realClock().now, chordMs = 1000 } = options;
  const bindings: Stored[] = [];
  const scopes: Array<{ name: string; modal: boolean }> = [{ name: "global", modal: false }];
  let pending: string[] = [];
  let pendingAt = 0;
  let characterKeys = true;

  const startsWith = (steps: string[], prefix: string[]) => prefix.every((step, i) => steps[i] === step);

  function add(binding: Binding): () => void {
    const stored: Stored = { ...binding, scope: binding.scope ?? "global", steps: parse(binding.keys, platform) };
    const clash = bindings.find(
      (b) => b.scope === stored.scope && (startsWith(b.steps, stored.steps) || startsWith(stored.steps, b.steps)),
    );
    if (clash) throw new Error(`"${binding.keys}" clashes with "${clash.keys}" (${clash.command}) in ${stored.scope}`);
    bindings.push(stored);
    return () => {
      const at = bindings.indexOf(stored);
      if (at >= 0) bindings.splice(at, 1);
    };
  }

  /** Open a layer. A modal one stops keys from reaching the layers under it. */
  function pushScope(name: string, { modal = false } = {}): () => void {
    const layer = { name, modal };
    scopes.push(layer);
    pending = [];
    return () => {
      const at = scopes.indexOf(layer);
      if (at > 0) scopes.splice(at, 1);
      pending = [];
    };
  }

  /** The bindings that could answer now, innermost layer first. */
  function reachable(): Stored[][] {
    const layers: Stored[][] = [];
    for (let i = scopes.length - 1; i >= 0; i--) {
      const { name, modal } = scopes[i]!;
      layers.push(bindings.filter((b) => b.scope === name && (characterKeys || !isCharacterOnly(b.steps))));
      if (modal) break;
    }
    return layers;
  }

  function match(steps: string[], press: Press): Outcome {
    for (const layer of reachable()) {
      const usable = layer.filter((b) => !press.inTextField || b.inTextFields);
      const exact = usable.find((b) => b.steps.length === steps.length && startsWith(b.steps, steps));
      // A held Ctrl+S must not run twice, and must not open the browser's Save dialog either.
      if (exact) return press.repeat && !exact.repeat ? { held: exact.command } : { command: exact.command };
      if (!press.repeat && usable.some((b) => startsWith(b.steps, steps))) return { pending: steps.join(" ") };
    }
    return null;
  }

  function handle(press: Press): Outcome {
    // The input method is building a word. Enter and the arrows are its own.
    if (press.isComposing || press.keyCode === 229) {
      pending = [];
      return null;
    }
    if (typedWithAltGr(press, platform)) return null;
    const step = combo(press);
    // Shift or Ctrl on its own must not break a sequence half way.
    if (step === null) return null;
    if (pending.length && now() - pendingAt > chordMs) pending = [];
    // The first key of a sequence, held a moment too long, starts repeating.
    if (pending.length && press.repeat) return { pending: pending.join(" ") };

    let steps = [...pending, step];
    let outcome = match(steps, press);
    // The key did not continue the sequence: read it as a first key.
    if (!outcome && pending.length) {
      steps = [step];
      outcome = match(steps, press);
    }
    pending = outcome && "pending" in outcome ? steps : [];
    if (pending.length) pendingAt = now();
    return outcome;
  }

  return {
    add,
    pushScope,
    handle,
    /** The switch WCAG 2.1.4 asks for. */
    setCharacterKeys(on: boolean): void {
      characterKeys = on;
      pending = [];
    },
    /** What a help dialog lists right now: nothing an inner layer has taken over. */
    help(): Array<{ keys: string; description: string; scope: string }> {
      const shown: Stored[] = [];
      for (const layer of reachable()) {
        shown.push(...layer.filter((b) => !shown.some((a) => startsWith(a.steps, b.steps) || startsWith(b.steps, a.steps))));
      }
      return shown
        .map((b) => ({ keys: label(b.keys, platform), description: b.description, scope: b.scope! }));
    },
  };
}

// Reference solutions.

/** Change one command's keys, unless another command would no longer be reachable. */
export function remap(
  current: Record<string, string>,
  command: string,
  keys: string,
  platform: Platform,
): { ok: true; keys: Record<string, string> } | { ok: false; clashesWith: string } {
  if (keys.trim() === "") {
    const rest = { ...current };
    delete rest[command];
    return { ok: true, keys: rest };
  }
  const wanted = parse(keys, platform);
  const clash = Object.entries(current).find(([other, taken]) => {
    if (other === command) return false;
    const steps = parse(taken, platform);
    const shorter = Math.min(steps.length, wanted.length);
    return steps.slice(0, shorter).every((step, i) => step === wanted[i]);
  });
  return clash ? { ok: false, clashesWith: clash[0] } : { ok: true, keys: { ...current, [command]: keys } };
}

/** A key held to do something. It ends by physical key, because Shift can change the character. */
export function createHold(code: string, on: { start: () => void; stop: () => void }) {
  let held = false;
  const release = () => {
    if (!held) return;
    held = false;
    on.stop();
  };
  return {
    down(press: Press): void {
      if (press.code !== code || press.repeat || press.inTextField || held) return;
      held = true;
      on.start();
    },
    up(press: Press): void {
      if (press.code === code) release();
    },
    /** No keyup arrives once the window has lost focus. */
    cancel: release,
  };
}
