# 150 · Migrating to TypeScript 6 and 7

> Level: L5 · Part 27 · Builds on: 144

## The problem

A library has not touched its `tsconfig.json` in years: `target: "es5"`, `moduleResolution: "node"`, `baseUrl`, `downlevelIteration`, `esModuleInterop: false` and no `strict`. TypeScript 5 builds it without a word. TypeScript 7 refuses five of those settings, and that is the easy part, because it says so. The harder part is what changes though you wrote nothing: `strict` is now on, `@types` packages are no longer loaded by themselves, the default module format is ES modules and the output can move to another folder. In the demo the old project fails on 7.1, and the changed one still writes the CommonJS its users expect.

## How it works

![Diagram: old tsconfig, then upgrade rules, then new errors](diagram.svg)

TypeScript 6.0 deprecated a set of options and changed several defaults. TypeScript 7.0, the compiler rewritten in Go, adopted the new defaults and turned every deprecation into an error. On 6.0 the deprecations can be silenced with `"ignoreDeprecations": "6.0"`; 7 has no such switch.

`upgradeNotes` separates the two kinds. A removed option stops the build. The list is `target` below ES2015, `downlevelIteration`, `moduleResolution` set to `node`, `node10` or `classic`, `module` set to `amd`, `umd`, `system` or `none`, `baseUrl`, `outFile`, and turning `esModuleInterop`, `allowSyntheticDefaultImports` or `alwaysStrict` off.

A new default needs a decision instead. `strict` is true, so old code meets null checks and implicit `any` at once. `types` is `[]`, so globals from `@types/node` or a test runner disappear until you name the packages; `["*"]` restores loading all of them on 7, and TypeScript 5 rejects that value. `rootDir` is the folder of the `tsconfig.json`, so a project that compiled `src/index.ts` to `out/index.js` now gets error 5011 and `out/src/index.js`. `module` is `esnext`. A side effect import such as `import "./theme.css"` is now an error when no declaration covers the file, even if the file exists.

Order matters. One setting for a CommonJS project, `moduleResolution: "bundler"` with `module: "commonjs"`, is accepted only from TypeScript 6. For a package you publish, the TypeScript guide recommends `module: "node18"`. Upgrade to 6 first, change the config there, then move to 7.

## The code

- [`upgradeNotes`](migrating-to-typescript-6-and-7.ts): reads `compilerOptions` and returns what is removed and what has a new default
- [`buildProject`](../../../lib/tsc.ts): builds a small project with TypeScript 5 or 7 and returns errors and output

## Run it

```bash
npx tsx chapters/part-27/150-migrating-to-typescript-6-and-7/demo.ts
npx vitest run 150-migr
```

<!-- demo-output:start -->
```text
MODEL: one old tsconfig, two compilers
[1/3] What the notes say about it
option                        kind         what to do                                                            
----------------------------  -----------  ----------------------------------------------------------------------
target                        removed      es2015 or newer, and another tool if you must ship ES5                
downlevelIteration            removed      delete it: it only affected ES5 output                                
moduleResolution              removed      bundler, or nodenext for code Node runs                               
baseUrl                       removed      delete it and write the prefix into each paths entry                  
esModuleInterop               removed      delete it, then change `import * as x` of CommonJS to a default import
strict                        new default  set false to keep the old checking, then ratchet                      
types                         new default  list the @types packages with globals you use, or ["*"] for all       
rootDir                       new default  set it to your source folder, or the output moves                     
noUncheckedSideEffectImports  new default  declare a module for stylesheet imports, or set false                 
[2/3] The same project built by each compiler
compiler  tsconfig  errors                       entry written  format  
--------  --------  ---------------------------  -------------  --------
5.x       old       none                         index.js       CommonJS
7.1       old       TS5011 TS5108 TS5102 TS5090  src/index.js   CommonJS
5.x       changed   TS5095                       index.js       CommonJS
7.1       changed   none                         index.js       CommonJS
[3/3] What TypeScript 7 said about the old one
  TS5011 The common source directory of 'tsconfig.json' is './src'
  TS5108 Option 'target=ES5' has been removed
  TS5108 Option 'moduleResolution=node10' has been removed
  TS5102 Option 'baseUrl' has been removed
  TS5090 Non-relative paths are not allowed
  TS5102 Option 'downlevelIteration' has been removed
  TS5108 Option 'esModuleInterop=false' has been removed

RESULT: TypeScript 5 built the old settings; TypeScript 7 refused 5 of them.
        with the notes applied, 7.1 builds it clean and still writes CommonJS.
        TypeScript 5 rejects that config (TS5095), so upgrade first and then change it.
```
<!-- demo-output:end -->

## Trade-offs

Keeping old behaviour with explicit settings gets the faster compiler quickly and postpones the cleanup. Taking the new defaults finds real mistakes and can mean thousands of errors at once; a ratchet that only lets the count fall spreads that work out. Do the two in separate pull requests, so a change in output is never mixed with a change in code.

The compiler is also a library. TypeScript 7.0 shipped without a programmatic API, and 7.1 added a new one that is not the old one. Tools that embed the compiler, such as some linters and template checkers, may need TypeScript 6 installed beside 7 until they move. Check each tool before changing the version everywhere.

Compare the output, not only the errors: build with both versions and diff the file list and the emitted code.

**Model limits:** the notes read one `compilerOptions` object. They do not follow `extends` or project references, and they cover the options listed, not every change in 6.0 or 7.0, such as the JavaScript and JSDoc differences. Checked against 5.9.3 and 7.1.2.

## How it's done in production

- TypeScript 6.0 announcement, [breaking changes and deprecations](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/): each option, its replacement and `ignoreDeprecations`
- TypeScript 7.0 announcement, [new defaults and removed options](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/): what became an error, and which tools still need 6
- TypeScript 7.1 announcement, [the new API](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/): what tools that embed the compiler move to
- [`ts5to6`](https://github.com/andrewbranch/ts5to6): an experimental tool that rewrites `baseUrl` and `rootDir`

## Interview angle

1. What breaks when a project upgrades from TypeScript 5 to 7? *Hint:* Removed options fail loudly and new defaults change behaviour quietly. *Follow-up:* Which of the quiet ones would reach production?
2. The upgrade shows hundreds of errors about `process` and `describe`. Why? *Hint:* `types` now defaults to an empty list. *Follow-up:* Why is listing packages better than loading all?
3. After upgrading, the published package has `dist/src/index.js`. What happened? *Hint:* `rootDir` is now the config's folder. *Follow-up:* What test would catch this before publishing?
4. Would you upgrade and turn on `strict` in one change? *Hint:* No, keep the compiler change and the code change apart. *Follow-up:* How would you ratchet a large codebase?
5. Why was `baseUrl` removed, and what replaces it? *Hint:* It also resolved bare imports that fail at run time. *Follow-up:* Write the new `paths` for a `src` prefix.
6. Your lint setup fails on TypeScript 7 while `tsc` passes. Why? *Hint:* It uses the compiler as a library, and that interface changed. *Follow-up:* How do you run both versions side by side?
7. How would you prove the upgrade changed no behaviour? *Hint:* Build with both and compare the files and their contents. *Follow-up:* What can still differ at run time if output matches?
8. Why go through 6 and not straight to 7? *Hint:* TypeScript 6 lets you silence the old options for a while and already accepts their replacements. *Follow-up:* What would you do on a monorepo where one package cannot move?

## Red flags

- `"ignoreDeprecations": "6.0"` added and forgotten, with 7 still ahead
- Upgrading and tightening checks in the same pull request
- Comparing error counts and never the emitted files
- Assuming a tool that imports `typescript` works because `tsc` does
- `types: ["*"]` kept for good, so every installed `@types` package is global again

## Challenges

1. **`keepBehaviour`**: from old options and a source folder, produce options for 7 that build the same files in the same format, without overriding anything already chosen.
2. **`withoutBaseUrl`**: rewrite every `paths` entry so it no longer needs `baseUrl`, including `..` segments.

```bash
npx vitest run --config vitest.challenges.config.ts 150-migr
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/150-migrating-to-typescript-6-and-7).

## Go further

- [Chapter 146](../146-variance-and-assignability/) (variance): what `strictFunctionTypes`, one part of `strict`, rejects
- [Chapter 149](../149-type-check-performance/) (type-check speed): why teams want the native compiler
- [Chapter 151](../151-types-for-published-packages/) (published types): what your users see after you upgrade
