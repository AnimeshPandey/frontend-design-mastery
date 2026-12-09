# 37 · Module Federation Tradeoffs

> Shared dep byte cost vs isolation.

## The problem

Host+remote either duplicate React (bytes) or share a singleton (version coupling).

## How it works

![Diagram](../assets/37-module-federation-tradeoffs.svg)

FederationModel compares shared vs isolated bundle bytes; remote fail keeps host up.

## The code

- [`createFederationModel`](module-federation-tradeoffs.ts)

## Run it

```bash
npx tsx 37-module-federation-tradeoffs/demo.ts
npx vitest run 37-module-federation-tradeoffs
```

<!-- demo-output:start -->
```text
SIMULATION: host+remote — shared singleton vs duplicate bytes
[1/3] Bundle cost
mode      totalBytes  shared  duplicated 
--------  ----------  ------  -----------
shared    290000      react   react      
isolated  390000      -       react,react
[2/3] Failure isolation
remote          hostUp  loaded  error             
--------------  ------  ------  ------------------
checkout(down)  true    false   remote-unavailable
admin(up)       true    true    -                 
[3/3] What the numbers mean
  Sharing matching versions saves bytes; isolation duplicates; host stays up.

RESULT: shared 290000B vs isolated 390000B; remote fail hostUp=true.
        Federation trades deploy independence for shared-dep coupling.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. When not to MFE.
2. Contract versioning.
3. SSR+MFE pain (26).
4. Security of remote code.
5. Shared singleton risks.
6. Deploy independence.
7. Failure isolation.
8. Measuring duplicate bytes.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Semver shared range.
2. Contract version gate.

```bash
npx vitest run --config vitest.challenges.config.ts 37-module-federation-tradeoffs
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
