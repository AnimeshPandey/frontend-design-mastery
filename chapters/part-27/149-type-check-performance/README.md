# 149 · Type-Check Performance

> Level: L6 · Part 27 · Builds on: 148

## The problem

The editor takes seconds to underline a mistake, and the type check in CI has crept from a pause to a coffee break. Someone turns on `skipLibCheck`, it gets a little better, and nobody can say why. A type check has no line in a profiler that a product engineer reads every day, so teams guess. The compiler does keep count of its own work, and those counts move in a way you can reason about. In the demo, one flag takes an empty browser program from tens of thousands of types to fewer than a hundred, and a template type with three short unions stops compiling.

## How it works

![Diagram: measure, then find the big number, then change one thing](diagram.svg)

`tsc --extendedDiagnostics` prints how many files were in the program, how many types were created, how many generic instantiations ran, and how long each phase took. The times change between machines and runs. The counts stay the same for the same files, compiler version and `--checkers` setting, so keep those fixed, compare counts, and time the result once on the machine that matters.

Three things usually make the counts large. The first is declarations you did not write: the DOM library and every `.d.ts` your program pulls in from `node_modules` are checked unless `skipLibCheck` is on. It saves the work, and it also stops checking your own `.d.ts` files, which the demo shows with a missing type name that goes unreported.

The second is multiplication. A template type over three unions has one member for each combination, and ten, twenty and forty literals per part give a thousand, eight thousand and sixty-four thousand. At 125,000 the compiler gives up with error 2590.

The third is recursion. When a conditional type returns the recursive call as it is, the compiler can loop without building up intermediate work, and this version reaches depth 999. When it wraps the call, here in a spread, it stops at 47. The counts still grow faster than the depth, because every step builds a longer tuple.

Declaration output is the quieter cost. A return type that was never named is written out in full wherever it appears, so the `.d.ts` repeats one shape three times. A named interface appears once and other files refer to it.

## The code

- [`readDiagnostics`, `combinations`, `templateProgram`](type-check-performance.ts)
- [`recursionProgram`, `formProgram`](type-check-performance.ts)
- [`tsc`](../../../lib/tsc.ts): runs the compiler and returns its output and error codes

## Run it

```bash
npx tsx chapters/part-27/149-type-check-performance/demo.ts
npx vitest run 149-type
```

<!-- demo-output:start -->
```text
MODEL: what the compiler counts, for one program changed one way at a time
[1/4] An empty program: the cost of declarations you did not write
lib         skipLibCheck  files  types   instantiations
----------  ------------  -----  ------  --------------
es2022      off           58     3,350   1,180         
es2022      on            58     85      0             
es2022,dom  off           59     28,192  27,068        
es2022,dom  on            59     85      0             
  a broken .d.ts you wrote: skipLibCheck off -> error TS2304, on -> compiles
[2/4] Template types multiply
literals per part  combinations  types    result      
-----------------  ------------  -------  ------------
10                 1,000         1,261    compiles    
20                 8,000         8,631    compiles    
40                 64,000        65,971   compiles    
50                 125,000       gave up  error TS2590
[3/4] Recursion: what the last line of the type does
style    depth  types    result      
-------  -----  -------  ------------
wrapped  20     534      compiles    
wrapped  47     1,641    compiles    
wrapped  48     1,697    error TS5114
tail     20     502      compiles    
tail     47     1,609    compiles    
tail     48     1,664    compiles    
tail     999    506,645  compiles    
tail     1000   507,649  error TS2589
[4/4] Declaration output for two functions that return the same form
return types  times the address shape is written out  characters in the .d.ts
------------  --------------------------------------  -----------------------
inferred      3                                       736                    
named         1                                       504                    

RESULT: skipping library checks took an empty browser program from 28,192 types to 85.
        it also stopped reporting errors in your own .d.ts files.
        a template type of 125,000 combinations does not compile at all.
```
<!-- demo-output:end -->

## Trade-offs

Work in this order: measure, find which count is large, change one thing, measure again. `--extendedDiagnostics` says how much work there is. `--generateTrace` writes a trace that shows which files and types it was spent on. `--explainFiles` says why a file is in the program at all, which often finds a test folder or a build output that `include` swept up.

`skipLibCheck` is the cheapest change and the one with a real loss: keep your hand-written declarations in `.ts` files, or check them in a separate run. Project references and `--incremental` avoid repeating work and add build configuration that someone has to own. TypeScript 7 checks in parallel and has a `--checkers` setting; it shortens the wait and does not make a program smaller. A faster transpiler in the build does not type check at all, so it changes how soon your code runs and not how soon a type mistake is found.

**Model limits:** tiny programs, one thread, TypeScript 7.1.2. The counts in the demo are for these files and flags. They show direction and limits, not what your project will save, and a count is not a time.

## How it's done in production

- TypeScript wiki, [Performance](https://github.com/microsoft/TypeScript/wiki/Performance): interfaces over intersections, annotated return types, base types over large unions, project references and traces
- TSConfig reference, [`skipLibCheck`](https://www.typescriptlang.org/tsconfig/skipLibCheck.html): saves time at the expense of type-system accuracy
- TypeScript 4.5 release notes, [tail recursion in conditional types](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-5.html): why returning the recursive call directly goes deeper
- TypeScript 7.0 announcement, [parallel checking and `--checkers`](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/): what the native compiler does at the same time

## Interview angle

1. The type check got slow. What do you do first? *Hint:* Measure with `--extendedDiagnostics` and find which count is large. *Follow-up:* Which count would a huge union raise?
2. What does `skipLibCheck` skip, exactly? *Hint:* Checking of every declaration file, including the ones you wrote. *Follow-up:* How would you keep your own declarations checked?
3. Why can a small template literal type stop the build? *Hint:* The members are the product of the union sizes, not the sum. *Follow-up:* What would you use instead for product codes?
4. What makes a recursive type tail recursive? *Hint:* A branch returns the recursive call with nothing done to it. *Follow-up:* Rewrite a wrapping type with an accumulator parameter.
5. Why would adding return types make a build faster? *Hint:* The compiler writes a name instead of the whole inferred shape. *Follow-up:* Where is this worth enforcing with a lint rule?
6. The editor is slow but CI is fine. What differs? *Hint:* The editor keeps one large program loaded and rechecks the open file as you type. *Follow-up:* How would project references change that?
7. A library upgrade doubled check time. How do you find the cause? *Hint:* Compare counts before and after, then read a trace. *Follow-up:* What can you do if the types are not yours?
8. Does moving the build to esbuild or SWC fix slow types? *Hint:* They remove types without checking them at all. *Follow-up:* Where does type checking run after that change?

## Red flags

- Changing settings until it feels faster, with no count or time before and after
- `skipLibCheck` turned on while hand-written `.d.ts` files carry real types
- A union built by multiplying other unions, in a type every component imports
- Treating a fast transpiler as a type check
- Working around recursion limits instead of limiting what the type has to compute

## Challenges

1. **`repeat`**: a type that is the text repeated `N` times, which still compiles at 500 and becomes `string` when the count is only known at run time.
2. **`parseSku`**: replace a union of every colour and size with a type a plain string cannot satisfy, plus the run-time check that produces it.

```bash
npx vitest run --config vitest.challenges.config.ts 149-type
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/149-type-check-performance).

## Go further

- [Chapter 148](../148-conditional-and-mapped-types/) (computed types): where recursion and distribution come from
- [Chapter 150](../150-migrating-to-typescript-6-and-7/) (upgrading): the move to the native compiler
- [Chapter 55](../../part-14/55-performance-regression-and-budgets/) (budgets): the same habit of measuring before and after, for pages
