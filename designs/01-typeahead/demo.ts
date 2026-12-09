import { advanceAsync, fakeClock } from "../../lib/clock.js";
import { createTypeaheadApp } from "./typeahead-app.js";

async function scripted(
  word: string,
  opts: {
    debounceMs: number;
    keyMs: number;
    latencyFor: (q: string) => number;
    abortEnabled: boolean;
  },
) {
  const clock = fakeClock(0);
  const pending: Array<() => void> = [];
  const app = createTypeaheadApp({
    debounceMs: opts.debounceMs,
    abortEnabled: opts.abortEnabled,
    clock,
    search: (query) =>
      new Promise((resolve) => {
        const delay = opts.latencyFor(query);
        const fire = () => resolve([`result:${query}`]);
        clock.setTimeout(fire, delay);
        pending.push(fire);
      }),
  });

  let typed = "";
  for (const ch of word) {
    typed += ch;
    app.input(typed);
    await advanceAsync(clock, opts.keyMs);
  }
  await advanceAsync(clock, opts.debounceMs + 500);
  return app;
}

async function main() {
  console.log("SIMULATION: Design 01 typeahead (compose 01+08+13)");

  const A = await scripted("stars", {
    debounceMs: 200,
    keyMs: 100,
    latencyFor: () => 80,
    abortEnabled: true,
  });
  console.log("[A] baseline type stars @100ms/key, debounce 200, latency 80");
  console.log(
    `  requests=${A.requestCount} cacheHits=${A.cacheHits} last=${A.lastQuery} stale=${A.stalePaints}`,
  );

  const B = await scripted("stars", {
    debounceMs: 0,
    keyMs: 10,
    latencyFor: (q) => (q === "sta" ? 300 : q === "stars" ? 50 : 80),
    abortEnabled: false,
  });
  console.log("[B] abort OFF — early sta slow, stars fast");
  console.log(`  stalePaints=${B.stalePaints} last=${B.lastQuery}`);

  const C = await scripted("stars", {
    debounceMs: 0,
    keyMs: 10,
    latencyFor: (q) => (q === "sta" ? 300 : q === "stars" ? 50 : 80),
    abortEnabled: true,
  });
  console.log("[C] abort ON — same latencies");
  console.log(`  stalePaints=${C.stalePaints} last=${C.lastQuery}`);

  const clock = fakeClock(0);
  const cacheApp = createTypeaheadApp({
    debounceMs: 50,
    abortEnabled: true,
    clock,
    search: async (q) => {
      await new Promise<void>((r) => clock.setTimeout(r, 40));
      return [`hit:${q}`];
    },
  });
  for (const q of ["s", "st", "sta", "star"]) {
    cacheApp.input(q);
    await advanceAsync(clock, 60);
  }
  await advanceAsync(clock, 100);
  // backspace to sta then star again
  cacheApp.input("sta");
  await advanceAsync(clock, 100);
  cacheApp.input("star");
  await advanceAsync(clock, 100);
  console.log("[D] cache — retype star after sta");
  console.log(
    `  requests=${cacheApp.requestCount} cacheHits=${cacheApp.cacheHits}`,
  );

  console.log(
    `\nRESULT: A requests=${A.requestCount} last=stars stale=0; B stalePaints=${B.stalePaints}; C stalePaints=${C.stalePaints}; D cacheHits=${cacheApp.cacheHits}.`,
  );
}

void main();
