# 151 · Types for Published Packages

> Level: L6 · Part 27 · Builds on: 146

## The problem

A shared library type checks in its own repository, ships a minor release, and two teams cannot build. One gets "Could not find a declaration file", although the package has types. The other has an exhaustive `switch` that no longer compiles, because the release "only added" a state. Neither failure can be seen from inside the library, where its source is checked and its published layout is never read. In the demo, one layout works for ES module users and fails CommonJS users on one Node mode, and four of six small changes break a consumer.

## How it works

![Diagram: published files, then consumer resolver, then types found](diagram.svg)

A consumer's compiler does not read your source. It follows the `exports` field of your `package.json`, matches conditions in order, and looks for a declaration file for the path it lands on. Under `node16`, `nodenext` and `bundler`, once `exports` exists the old top level `types` field is not used, so declarations in a separate folder need a `types` condition. The older `node10` resolution still reads it. A `types` condition listed after `default` can be silently ignored: if a `.d.ts` file sits beside the JavaScript, even a stale one, the first match wins.

A declaration file also has a module format. A `.d.ts` in a package with `"type": "module"` says "this is an ES module", and `.d.cts` says CommonJS. One shared `.d.ts` for both `import` and `require` therefore tells a CommonJS user that the package is ESM. Under `node16` and `node18` that is error 1479 for an `import` statement in a CommonJS file, and error 1471 for `import x = require(...)`, the form the demo uses. Newer modes allow `require` of ES modules and accept it.

`lintExports` checks an `exports` map for those two layouts. The tests install each shape into a temporary `node_modules` and compile a consumer, so every rule is backed by a real error.

The second half is change over time. `consumerBreaks` compiles the same consumer lines against the old and the new declarations and returns the lines that stopped working. Adding a required option breaks callers who pass options. Adding a member to a returned union breaks exhaustive switches. Adding a required field to a result breaks hand-built test doubles. Turning an `interface` into a type alias breaks module augmentation. Widening what a function accepts is usually safe.

## The code

- [`lintExports`](types-for-published-packages.ts): two layouts that fail for some users
- [`consumerBreaks`](types-for-published-packages.ts): the lines a release stops compiling

## Run it

```bash
npx tsx chapters/part-27/151-types-for-published-packages/demo.ts
npx vitest run 151-types
```

<!-- demo-output:start -->
```text
MODEL: one tiny package, published four ways, then changed
[1/3] What three users' compilers find
layout                      import, nodenext  require, nodenext  require, node18  lint of exports                   
--------------------------  ----------------  -----------------  ---------------  ----------------------------------
no declarations             TS7016            TS7016             TS7016           clean                             
only a top level "types"    TS7016            TS7016             TS7016           clean                             
one .d.ts for both formats  typed             typed              TS1471           types-shared-by-import-and-require
a .d.ts and a .d.cts        typed             typed              typed            clean                             
[2/3] The same consumer code against each new release
change                     what stops compiling
-------------------------  --------------------
add an optional option     nothing             
add a required option      a call              
add a state to the union   an exhaustive switch
add a field to the result  a test double       
interface to type alias    an augmentation     
accept a URL object too    nothing             
[3/3] Version the release by what broke
  minor  add an optional option
  major  add a required option
  major  add a state to the union
  major  add a field to the result
  major  interface to type alias
  minor  accept a URL object too

RESULT: one shared .d.ts types ES module users and fails CommonJS users on node18.
        4 of 6 changes broke the consumer, including ones that only add something.
```
<!-- demo-output:end -->

## Trade-offs

Publishing only ES modules removes half of this chapter: one format, one declaration file. It also shuts out users who cannot load ESM, so decide from who installs you. A dual package needs two declaration files and can load twice at run time, with two copies of any module state. Generate both from the build instead of copying by hand, and test the tarball that will be published, not the folder you work in.

For versioning, decide what you promise. Treating every type error as a major release is honest and makes majors frequent. A written policy that says new union members may appear in minor releases is cheaper, if consumers are told to handle unknown values in a `default` branch and not to assert `never` there.

**Model limits:** `lintExports` reads the `exports` map only. It does not know which files exist or expand wildcard patterns, it ignores `typesVersions`, and it misses one declaration file repeated under both `import` and `require`. `consumerBreaks` finds only what your sample consumer does; a real user may do something else. Checked with TypeScript 7.1.2.

## How it's done in production

- TypeScript Modules Reference, [conditional `exports`](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-exports): which conditions match, in what order, and `.d.mts` and `.d.cts`
- TypeScript Handbook, [Publishing declaration files](https://www.typescriptlang.org/docs/handbook/declaration-files/publishing.html): bundled types or `@types`
- Node.js, [conditional exports](https://nodejs.org/api/packages.html#conditional-exports): key order is the priority at run time too
- [Are the types wrong?](https://github.com/arethetypeswrong/arethetypeswrong.github.io): checks a published package the way different consumers resolve it

## Interview angle

1. A package has types, and a user gets "no declaration file". Why? *Hint:* Their resolver follows `exports`, which hides the top level `types`. *Follow-up:* How would you catch this before publishing?
2. Why does the order of keys in `exports` matter? *Hint:* Conditions are tried in order and the first usable match wins. *Follow-up:* Where do `types` and `default` go?
3. What is wrong with one `.d.ts` for a dual package? *Hint:* A declaration file has one format, and there are two. *Follow-up:* Which users see the error and which do not?
4. Is adding a member to a union a breaking change? *Hint:* For code that reads it, yes; for code that writes it, no. *Follow-up:* What policy would you write down?
5. You added a property to a returned object. Who can break? *Hint:* Anyone who builds that object themselves, usually in tests. *Follow-up:* How could the library make that easier?
6. Why would `interface` to `type` break a user? *Hint:* An interface can be reopened by declaring it again, and a type alias cannot. *Follow-up:* When do you want to stop augmentation on purpose?
7. How would you test that a release does not break types? *Hint:* Compile sample consumers against the packed package, old and new. *Follow-up:* What goes into the sample consumer?
8. Would you publish only ES modules today? *Hint:* It depends on which runtimes and tools your users have. *Follow-up:* What do you check before dropping CommonJS?

## Red flags

- A `types` condition listed after `default` or `import`
- One declaration file shared by `import` and `require`
- Testing the types only inside the library's own repository
- "It only adds a field, so it is a patch"
- Importing from a deep path the `exports` field does not list

## Challenges

1. **`dualExports`**: the `exports` map for a package that ships both formats, so that `import` and `require` are both typed on `node18`.
2. **`releaseType`**: from old declarations, new ones and sample consumer lines, say `major`, `minor` or `patch`.

```bash
npx vitest run --config vitest.challenges.config.ts 151-types
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/151-types-for-published-packages).

## Go further

- [Chapter 146](../146-variance-and-assignability/) (variance): why widening an input is safe and narrowing is not
- [Chapter 150](../150-migrating-to-typescript-6-and-7/) (upgrading): when your users change compiler
- [Chapter 134](../../part-25/134-package-publishing-and-build-provenance/) (package publishing): what else a release has to carry
