# ADR 0006: Design tokens as CSS custom properties in cascade layers

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** design system team
- **Consulted:** brand design, two product teams that theme per customer

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Colours and spacing are compiled Sass variables, one CSS bundle per theme, plus a runtime CSS-in-JS theme object in newer components. Switching theme at runtime re-renders inline styles: 500 layouts for 500 components, against 1 with CSS variables (chapter 40). Runtime CSS-in-JS inserts 436 rules on first render and 1842 over 10 renders (chapter 70). Pages flash the wrong theme for 2 frames before hydration (chapter 41). Application overrides fight the library: 155 of 200 natural overrides lose without cascade layers (chapter 70).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (Sass per theme plus runtime CSS-in-JS) | none | 500 layouts per theme switch; 2 flash frames; 155 of 200 overrides lose | medium | two-way |
| CSS custom properties from one token source, `@layer` ordering, theme script before paint | medium: token pipeline, migrate components | 1 layout per switch, 0 flash frames, 0 lost overrides | low | two-way |
| Runtime CSS-in-JS theme object everywhere | medium | keeps 1842 inserted rules over 10 renders and per-node work | medium: server rendering and streaming complexity | two-way |

## Decision

Keep one token source (JSON) that generates CSS custom properties per theme. Ship components as extracted CSS in a library layer, with application styles in a later layer. Apply the theme class from a small blocking script before first paint (chapter 41). We give up computing styles in JavaScript at runtime. Dynamic values go through custom properties instead.

## Consequences

- A theme switch is one attribute change; customer themes are data, not builds.
- Token names become a public API. Renames follow the deprecation rules for component APIs (chapter 68).
- The inline theme script must stay tiny and covered by the CSP hash list (chapter 24).
- Runtime CSS-in-JS is frozen: no new components use it, and existing ones migrate when touched.

## Fitness function

- A contrast check over every theme's text and background token pairs in CI, with 0 failures allowed. The model found 1 failing pair (chapter 41).
- A visual test switches theme and asserts 1 layout and 0 frames in the wrong theme.
- A stylesheet test asserts every library rule sits inside its layer, so application overrides win without `!important` (chapter 70).

## Revisit when

- A target browser lacks cascade layers or custom properties in a way that hurts more than 1% of traffic.
- Customers need theming beyond tokens, such as layout or component swaps. That is a component API question, not a token question.
