# 41 · Theming Runtime Cost

> Level: L4 · Part 12 · Builds on: 26, 40

> FOUC frames without pre-hydration theme vs blocker.

## The problem

Dark mode needs the right theme applied before the first paint. If the page paints with the default theme and a script switches it after hydration, users see a flash of the wrong theme and the repaint costs work. The preference also has two sources, the operating system and an explicit user choice, and colours must stay legible whichever theme wins.

## How it works

![Diagram](../assets/41-theming-runtime-cost.svg)

`createThemingModel()` resolves a `ThemeMode` of `light`, `dark` or `system` from the user's setting and the system's `prefers-color-scheme`. `bootWithoutBlocker` models applying the theme after the app loads and counts the `foucFrames` painted in the wrong theme, while `bootWithBlocker` models a small inline script in the head that reads the stored preference and sets the theme before first paint. `auditContrast(pairs)` counts foreground and background pairs that fail a contrast threshold. In the demo, the default boot paints 2 wrong-theme frames and the blocker boot paints 0, and the audit finds 1 failing pair.

## The code

- [`createThemingModel`](theming-runtime-cost.ts)

## Run it

```bash
npx tsx 41-theming-runtime-cost/demo.ts
npx vitest run 41-theming-runtime-cost
```

<!-- demo-output:start -->
```text
SIMULATION: FOUC without pre-hydration theme vs inline blocker
[1/3] Boot strategies
strategy        foucFrames  applied
--------------  ----------  -------
no-blocker      2           dark   
inline-blocker  0           dark   
[2/3] Contrast audit
  contrast failures: 1
[3/3] What the numbers mean
  Inline blocker reads prefers-color-scheme / stored pref before paint.

RESULT: FOUC frames without blocker 2; with blocker 0; contrast fails 1.
        Pre-hydration theme script → 0 FOUC frames.
```
<!-- demo-output:end -->

## Trade-offs

An inline blocking script guarantees no flash but adds a few hundred bytes of render-blocking JavaScript that must run before the page paints. Following the system preference alone needs no storage but ignores users who choose differently, while storing a choice needs a precedence rule and a cookie if the server renders the page. Theme changes repaint the page, so paint containment can limit the cost, and every theme needs its own contrast check.

**Model limits:** wrong-theme frames and contrast failures for one boot sequence; it omits theme classes rendered on the server from a cookie, transitions between themes and contrast of non-text elements.

## How it's done in production

- MDN [`prefers-color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme): reading and reacting to the system setting
- web.dev [`prefers-color-scheme`: hello darkness, my old friend](https://web.dev/articles/prefers-color-scheme): building dark mode without a flash
- MDN [`color-scheme`](https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme): telling the browser which themes the page supports
- W3C [WCAG 2.2: Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html): the thresholds the audit checks
- MDN [CSS `contain`](https://developer.mozilla.org/en-US/docs/Web/CSS/contain): limiting how much a theme repaint touches

## Interview angle

1. How do you avoid a theme flash on first load? *Hint:* Run a tiny inline script in the head that reads the stored or system preference and sets the theme before first paint, cutting the demo's 2 flash frames to 0. *Follow-up:* What does the blocking script cost you?
2. How do system and user theme preferences interact? *Hint:* An explicit user choice should win over the system setting, and the system value applies only when the user picked automatic. *Follow-up:* How do you offer a way back to automatic?
3. How do you check accessibility contrast across themes? *Hint:* Check text and UI component contrast ratios for every theme against WCAG thresholds, in the audit and in CI. *Follow-up:* Which colour pairs fail most often?
4. How do you theme a canvas, compared with CSS (chapter 38)? *Hint:* A canvas does not inherit CSS, so read the resolved theme tokens in script and redraw when the theme changes. *Follow-up:* What redraw triggers do you wire up?
5. How does prefers-color-scheme work, and how do you react to changes? *Hint:* The media query reflects the OS setting and a matchMedia listener fires when it changes, so update the theme if the user chose system. *Follow-up:* What happens to a tab that stays open overnight?
6. Why put the theme as a class on the html element? *Hint:* A class on the root scopes all variables for the whole page and can be set in server HTML and by the early script before any render. *Follow-up:* What if two tabs disagree?
7. Where should the theme preference be stored? *Hint:* Use localStorage for client-only apps, or a cookie so the server can render the right theme into the first HTML. *Follow-up:* What changes under a strict CSP?
8. How do you measure theme flash in frames? *Hint:* Capture a filmstrip or trace of the first frames and count those painted in the wrong theme, as foucFrames does. *Follow-up:* How would you catch this regression in CI?

## Red flags

- Applying the theme only after hydration, which flashes the wrong theme
- Ignoring an explicit user choice and following only the system setting
- Storing the preference where the server cannot read it, so server HTML always flashes
- Checking contrast in one theme only
- Using colour alone to carry meaning in either theme

## Challenges

1. **`themeRepaint`**: with `contain` set, a theme switch paints fewer than all `nodes`.
2. **`resolveTheme`**: an explicit user preference wins over the system preference.

```bash
npx vitest run --config vitest.challenges.config.ts 41-theming-runtime-cost
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/41-theming-runtime-cost).

## Go further

- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): server HTML that already carries the theme
- [Chapter 40](../40-design-tokens-perf/) (design tokens and performance): the tokens a theme switch rewrites
- [Chapter 38](../38-canvas-virtual-grid/) (canvas virtual grid): theming content that is drawn rather than styled
- [Chapter 18](../18-images-and-cls/) (images and CLS): other first-paint shifts to avoid
