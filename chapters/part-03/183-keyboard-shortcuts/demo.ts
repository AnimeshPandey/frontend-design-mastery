import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { ariaKeys, combo, createShortcuts, keyName, label, type Press } from "./keyboard-shortcuts.js";

const show = (o: ReturnType<ReturnType<typeof createShortcuts>["handle"]>) =>
  o === null ? "left to the browser" : "command" in o ? o.command : "held" in o ? "held, ignored" : `waiting after "${o.pending}"`;

section("MODEL: shortcuts over plain event objects, as a browser reports them");

section("[1/5] Which key did the person mean?");
type Case = { who: string; press: Press; meant: boolean };
const cases: Case[] = [
  { who: "US, the key marked K", press: { key: "k", code: "KeyK", ctrlKey: true }, meant: true },
  { who: "Dvorak, the key marked K", press: { key: "k", code: "KeyV", ctrlKey: true }, meant: true },
  { who: "Dvorak, the key marked T", press: { key: "t", code: "KeyK", ctrlKey: true }, meant: false },
  { who: "Russian, the K position", press: { key: "л", code: "KeyK", ctrlKey: true }, meant: true },
  { who: "Mac, Option with K", press: { key: "˚", code: "KeyK", altKey: true }, meant: true },
];
const rules: Array<[string, (p: Press) => boolean]> = [
  ['key === "k"', (p) => p.key === "k"],
  ['code === "KeyK"', (p) => p.code === "KeyK"],
  ['keyName() === "k"', (p) => keyName(p) === "k"],
];
table(
  ["who pressed", "key", "code", "meant K", ...rules.map(([name]) => name)],
  cases.map((c) => [c.who, c.press.key, c.press.code, c.meant ? "yes" : "no", ...rules.map(([, rule]) => (rule(c.press) === c.meant ? "right" : "WRONG"))]),
);
const wrong = rules.map(([name, rule]) => `${name} ${cases.filter((c) => rule(c.press) !== c.meant).length}`);
result([`wrong answers out of ${cases.length}: ${wrong.join(", ")}`]);

section("[2/5] Keys that are typing, not commands");
const clock = fakeClock();
const editor = createShortcuts({ platform: "other", now: () => clock.now() });
editor.add({ keys: "enter", command: "send message", description: "Send", inTextFields: true });
editor.add({ keys: "e", command: "archive", description: "Archive" });
editor.add({ keys: "ctrl+alt+a", command: "select all accounts", description: "Select all" });
const typing: Array<[string, Press]> = [
  ["Enter that confirms a Japanese word", { key: "Enter", code: "Enter", isComposing: true, inTextField: true }],
  ["Same, seen only as keyCode 229", { key: "Enter", code: "Enter", keyCode: 229, inTextField: true }],
  ["AltGr+A types ą on a Polish layout", { key: "ą", code: "KeyA", ctrlKey: true, altKey: true, altGraph: true, inTextField: true }],
  ["The letter e in a search box", { key: "e", code: "KeyE", inTextField: true }],
  ["The letter e on the list", { key: "e", code: "KeyE" }],
];
table(["what happened", "a naive match", "this handler"], typing.map(([what, press]) => {
  const naive = press.key === "Enter" ? "send message"
    : press.ctrlKey && press.altKey && press.code === "KeyA" ? "select all accounts"
    : press.key === "e" ? "archive" : "nothing";
  return [what, naive, show(editor.handle(press))];
}));
result([`of ${typing.length} presses, ${typing.filter(([, p]) => editor.handle(p) !== null).length} is a command`]);

section("[3/5] One key, three layers");
const app = createShortcuts({ platform: "other", now: () => clock.now() });
app.add({ keys: "escape", command: "clear the selection", description: "Clear", inTextFields: true });
app.add({ keys: "mod+k", command: "open search", description: "Search", inTextFields: true });
app.add({ keys: "escape", command: "close the side panel", description: "Close panel", scope: "panel", inTextFields: true });
app.add({ keys: "escape", command: "close the dialog", description: "Close dialog", scope: "dialog", inTextFields: true });
const escape: Press = { key: "Escape", code: "Escape" };
const search: Press = { key: "k", code: "KeyK", ctrlKey: true };
const layers: string[][] = [["page", show(app.handle(escape)), show(app.handle(search))]];
const closePanel = app.pushScope("panel");
layers.push(["page + panel", show(app.handle(escape)), show(app.handle(search))]);
const closeDialog = app.pushScope("dialog", { modal: true });
layers.push(["page + panel + modal dialog", show(app.handle(escape)), show(app.handle(search))]);
table(["open", "Esc", "Ctrl+K"], layers);
closeDialog();
closePanel();
result([`after both close, Esc answers "${show(app.handle(escape))}" again`]);

section('[4/5] Sequences: "g i" goes to the inbox');
const mail = createShortcuts({ platform: "other", now: () => clock.now(), chordMs: 1000 });
mail.add({ keys: "g i", command: "go to inbox", description: "Inbox" });
mail.add({ keys: "g s", command: "go to sent", description: "Sent" });
mail.add({ keys: "s", command: "star", description: "Star" });
const g: Press = { key: "g", code: "KeyG" };
const i: Press = { key: "i", code: "KeyI" };
const s: Press = { key: "s", code: "KeyS" };
const sequence = (first: Press, waitMs: number, second: Press) => {
  mail.handle(first);
  clock.advance(waitMs);
  return show(mail.handle(second));
};
table(["pressed", "result"], [
  ["g, then i 300 ms later", sequence(g, 300, i)],
  ["g, then i 1500 ms later", sequence(g, 1500, i)],
  ["g, then s", sequence(g, 300, s)],
  ["g, a pause of 1500 ms, then s", sequence(g, 1500, s)],
]);
let clash = "";
try {
  mail.add({ keys: "g", command: "group", description: "Group" });
} catch (error) {
  clash = (error as Error).message;
}
result([clash]);

section("[5/5] Telling people, and letting them turn single keys off");
table(
  ["shortcut", "on a Mac", "elsewhere", "aria-keyshortcuts elsewhere"],
  ["mod+k", "mod+shift+p", "g i"].map((k) => [k, label(k, "mac"), label(k, "other"), ariaKeys(k, "other") ?? "(cannot be written)"]),
);
const before = mail.help().length;
mail.setCharacterKeys(false);
result([
  `help lists ${before} shortcuts with character keys on and ${mail.help().length} with them off`,
  `Shift+/ on a US layout is the step "${combo({ key: "?", code: "Slash", shiftKey: true })}"`,
]);
