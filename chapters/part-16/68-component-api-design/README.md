# 68 · Component API Design

> Level: L5 · Part 16 · Builds on: 14, 40

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/68-component-api-design/). Bug cases on this topic: [Shipping a Design System v3 Without Breaking 40 Apps](https://frontendcasebook.com/design-system-major-version/), [Subgrid for Design System Rows](https://frontendcasebook.com/subgrid-alignment/), [useImperativeHandle Escape Hatches](https://frontendcasebook.com/ref-imperative-escape/), [Storybook as Living Docs](https://frontendcasebook.com/component-storybook-docs/).
<!-- casebook:end -->

## The problem

A design-system Button starts with a `primary` prop. A year later it has ten booleans: `primary`, `secondary`, `danger`, `ghost`, `small`, `large`, `loading`, `disabled`, `iconOnly` and `fullWidth`. The type now accepts 1,024 combinations, and only 240 of them mean anything; `<Button primary danger small large>` compiles and renders something nobody designed. Its sibling, the Card, grew a prop for every part a team wanted to change, so with 10 optional parts it has 1,024 layouts to handle internally. Then the team releases a change that removes no prop, a size union that drops `"xs"`, as a minor version, and every app that used `"xs"` fails its type check after a routine upgrade.

## How it works

![Diagram: props before, then diff, then semver bump](diagram.svg)

`booleanStates` counts every combination of a set of boolean props and how many respect the groups that must be exclusive; `unionStates` counts what the type accepts once each exclusive group becomes one union prop (`variant: "primary" | "secondary" | …`, `size: "sm" | "md" | "lg"`). For the Button that is 1,024 accepted states, 784 of them nonsense, against exactly 240 with unions. Compound components apply the same idea to structure: `<Card.Header>`, `<Card.Media>` and `<Card.Footer>` render themselves and the consumer composes them, so the Card handles k parts instead of 2^k layouts.

`classify` compares two prop specifications and returns the semver bump with its reasons. Removing a prop, adding a required one, making an optional one required or dropping a member from a union is major; adding an optional prop, widening a union or making a prop optional is minor; anything else is a patch. `makeApi` and `applyChange` generate random prop changes: of 1,000, 550 are breaking, and 326 of those (59.3%) remove no prop at all. Those are the easiest to label minor by mistake.

## The code

- [`booleanStates`, `unionStates`](component-api-design.ts): what a props type accepts against what it means
- [`classify`, `makeApi`, `applyChange`, `CHANGES`](component-api-design.ts): semver bumps for changes to a component's props

## Run it

```bash
npx tsx chapters/part-16/68-component-api-design/demo.ts
npx vitest run 68-component-api-design
```

<!-- demo-output:start -->
```text
MODEL: a Button's props, a Card's optional parts, and random changes to a component's props
[1/3] Button: 4 variants, 2 sizes, loading, disabled, iconOnly, fullWidth
API                                                            states the type accepts  meaningful states  nonsense states accepted
-------------------------------------------------------------  -----------------------  -----------------  ------------------------
10 boolean props                                               1024                     240                784
variant: "primary" | … , size: "sm" | "md" | "lg", 4 booleans  240                      240                0
[2/3] Card with k optional parts (header, media, body, footer, …): layouts the component itself must handle
optional parts  one component with a prop per part  compound parts (<Card.Header> …)
--------------  ----------------------------------  --------------------------------
4               16                                  4
6               64                                  6
8               256                                 8
10              1024                                10
[3/3] Classifying a change to a component's props as a semver bump
change                       bump   first reason
---------------------------  -----  --------------------------
add optional prop            minor  added optional prop8
add required prop            major  added required prop8
remove prop                  major  removed prop2
rename prop                  major  removed prop6
widen a union                minor  prop5 also accepts v3
narrow a union               major  prop6 no longer accepts v2
make optional prop required  major  prop1 became required
make required prop optional  minor  prop5 became optional
docs or styling only         patch  no prop changed
1000 random changes: 550 are breaking, and 326 of those remove no prop

RESULT: 10 boolean props accept 1024 states of which 240 mean something; unions for variant and size accept exactly 240.
        a Card with 10 optional parts has 1024 layouts to handle as props, 10 as compound parts.
        of 1000 random prop changes 550 are breaking, and 326 of them (59.3%) remove no prop: they narrow a union, add a required prop or make one required.
```
<!-- demo-output:end -->

## Trade-offs

Union props make impossible states unrepresentable and give one place to add a variant, but each union is a contract: adding a member is minor for the component and still breaks consumers who switch over the value exhaustively. Compound components remove the layout explosion and let consumers reorder or omit parts, at the cost of a larger surface to document and parts that only work inside their parent, which needs context and a clear error when misused. A prop per customization is quicker to add and easier to discover in autocomplete; it is the right call for a handful of stable options and the wrong one for structure. Strict semver for a component library makes upgrades predictable, but only if the bump is decided from a diff of the public types (with a tool such as API Extractor) rather than remembered; visual changes such as spacing or colour are not captured by types at all and need visual regression tests.

**Model limits:** props are plain unions of string literals with a required flag, with no nested objects, generics or default values, and every exclusive group is known in advance. Behaviour and styling changes, which can be just as breaking, are invisible to the classifier.

## How it's done in production

- [Semantic Versioning 2.0.0](https://semver.org/): what major, minor and patch promise to consumers
- [API Extractor: the API report](https://api-extractor.com/pages/overview/demo_api_report/): an API report from a package's public TypeScript types, reviewed and diffed in CI
- [Radix Primitives: composition](https://www.radix-ui.com/primitives/docs/guides/composition): compound parts and `asChild`, a widely used compound-component API
- Kent C. Dodds, [React Hooks: Compound Components](https://kentcdodds.com/blog/compound-components-with-react-hooks): the pattern with context, step by step
- [TypeScript: type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html): how function parameters are compared, bivariantly unless `strictFunctionTypes` is on, which is what makes callback changes tricky
- [react-codemod](https://github.com/reactjs/react-codemod): automated code rewrites, the usual companion to a removal in a major version

## Interview angle

1. Why prefer a variant union over several boolean props? *Hint:* Booleans accept every combination: 1,024 states for the demo's ten flags against 240 meaningful ones, while unions accept exactly the 240. *Follow-up:* When are independent booleans still fine?
2. When would you use compound components instead of props? *Hint:* When consumers need to arrange or replace structure: k parts instead of 2^k layouts the component must handle. *Follow-up:* How do the parts share state with the parent?
3. Which prop changes are breaking even though no prop was removed? *Hint:* Narrowing a union, adding a required prop and making an optional prop required: 59.3% of breaking changes in the demo removed no prop. *Follow-up:* How would you catch these in CI?
4. Why is passing a new value to a consumer's callback a breaking change? *Hint:* Callback parameters are contravariant: a handler written for "open" or "closed" may not handle a new "pinned" value. *Follow-up:* How can you add the value without a major release?
5. How do you remove a prop from a widely used component? *Hint:* Deprecate it with a warning and a replacement, ship a codemod, and remove it only in the next major version. *Follow-up:* How do you know when usage has reached zero?
6. How would you design the props of a component used by 50 teams? *Hint:* Few required props, unions for variants, composition for structure, and an API report reviewed on every change. *Follow-up:* Who approves a new prop?
7. What does a component library's major version cost its consumers, and how do you lower that cost? *Hint:* Every app must upgrade and fix breakages; batch breaking changes, ship codemods, and keep majors rare. *Follow-up:* How long do you support the previous major?
8. How do you handle visual changes that no type captures? *Hint:* Visual regression tests per variant and a written policy on which visual changes count as breaking. *Follow-up:* Is a spacing change major, minor or patch?

## Red flags

- A new boolean prop for each design request
- Props that only make sense together, such as `iconOnly` with no icon
- Releasing a narrowed union or a newly required prop as a minor version
- Removing a prop with no deprecation period, warning or codemod
- Exposing internal sub-components' props through the parent as `headerProps`, `footerProps`, …

## Challenges

1. **`classifyWithCallbacks`**: extend the classifier to callback props, where the union lists the values a callback may receive: receiving a new value is major for consumers and no longer receiving one is minor.
2. **`createDeprecations`**: a deprecation lifecycle: warn once per prop from the version that deprecated it, report an error with the replacement from the next major version on, and compare versions numerically, so that 2.10.0 comes after 2.5.0.

```bash
npx vitest run --config vitest.challenges.config.ts 68-component-api-design
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-16/68-component-api-design).

## Go further

- [Chapter 14](../../part-03/14-selection-and-focus/) (selection and focus): the keyboard behaviour a component's API has to protect
- [Chapter 40](../../part-12/40-design-tokens-perf/) (design tokens and performance): the tokens the variants map to
- [Chapter 66](../66-dependency-graph-health/) (dependency graph health): how many modules a breaking change reaches
- [Chapter 69](../69-web-components-and-shadow-dom/) (web components and shadow DOM): the same API questions for custom elements
- [API Extractor](https://api-extractor.com/pages/overview/intro/): turning the public surface into a reviewed file
