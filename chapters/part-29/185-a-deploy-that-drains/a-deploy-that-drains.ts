export interface Request {
  at: number; // milliseconds
  duration: number; // time needed to answer
  client: string; // one client keeps one connection and reuses it
  stream?: boolean; // a long answer that can be ended early and resumed
}

export interface Fleet {
  signalAt: number; // when the instance is told to stop
  routingLag: number; // how long after that the balancer still opens connections to it
  idleTimeout: number; // how long the server keeps an unused connection
}

export interface Plan {
  listenFor: number; // keep accepting new connections this long after the signal
  closeAfterAnswer: boolean; // send Connection: close on answers written after the signal
  limit: number; // the process is killed this long after the signal
  handOverStreams: boolean; // end streams with a place to resume from
}

export type Outcome = "answered" | "cut" | "refused" | "elsewhere" | "handed over";

/** Replaces one instance. `null` is no signal handler: the process exits when it is told to stop. */
export function replace(requests: Request[], plan: Plan | null, fleet: Fleet): { outcomes: Outcome[]; exitedAt: number } {
  const { signalAt, routingLag, idleTimeout } = fleet;
  const stopAt = signalAt + (plan?.listenFor ?? 0);
  const killAt = signalAt + (plan?.limit ?? 0);
  const openUntil = new Map<string, number>(); // the last moment a client's connection can carry a request
  const taken: { index: number; end: number }[] = [];
  const outcomes: Outcome[] = new Array(requests.length);
  let neededUntil = stopAt; // the process stays while it listens or holds a connection

  const inOrder = requests.map((request, index) => ({ request, index })).sort((a, b) => a.request.at - b.request.at);
  for (const { request, index } of inOrder) {
    const { at, client, stream } = request;
    const alive = at < signalAt || at < Math.min(killAt, neededUntil);
    const kept = alive && at <= (openUntil.get(client) ?? -1);
    if (!kept) {
      if (at >= signalAt + routingLag) {
        outcomes[index] = "elsewhere"; // the balancer has stopped choosing this instance
        continue;
      }
      if (at >= signalAt && at >= stopAt) {
        outcomes[index] = "refused";
        continue;
      }
    }

    let end = at + request.duration;
    if (stream && plan?.handOverStreams && end > signalAt) {
      end = Math.max(at, signalAt);
      outcomes[index] = "handed over";
    }
    const closes = plan?.closeAfterAnswer === true && end >= signalAt;
    let open = closes ? end : end + idleTimeout;
    // closing the server drops the connections that are idle at that moment, not the busy ones
    if (!closes && end <= stopAt && open > stopAt) open = stopAt;
    openUntil.set(client, open);
    neededUntil = Math.max(neededUntil, open);
    taken.push({ index, end });
  }

  const exitedAt = Math.min(killAt, neededUntil);
  for (const { index, end } of taken) outcomes[index] ??= end > exitedAt ? "cut" : "answered";
  return { outcomes, exitedAt };
}

export const FLEET: Fleet = { signalAt: 10_000, routingLag: 5_000, idleTimeout: 5_000 };
const GRACE = 30_000;
const DRAIN = { closeAfterAnswer: true, limit: GRACE, handOverStreams: false };

export const PLANS = {
  "no handler": null,
  "close, then wait": { listenFor: 0, closeAfterAnswer: false, limit: GRACE, handOverStreams: false },
  "listen 6 s more, keep connections": { ...DRAIN, listenFor: 6_000, closeAfterAnswer: false },
  "listen 2 s more, close each": { ...DRAIN, listenFor: 2_000 },
  "listen 6 s more, close each": { ...DRAIN, listenFor: 6_000 },
  "and hand streams over": { ...DRAIN, listenFor: 6_000, handOverStreams: true },
} satisfies Record<string, Plan | null>;

/** 40 seconds of traffic: six clients that keep a connection, a new one twice a second, a slow report and two streams. */
export function traffic(): Request[] {
  const requests: Request[] = [];
  [200, 400, 900, 1500, 1800, 600].forEach((duration, i) => {
    for (let at = i * 300; at < 40_000; at += 2_000) requests.push({ at, duration, client: `kept-${i + 1}` });
  });
  for (let n = 0; n < 80; n++) requests.push({ at: n * 500, duration: [100, 300, 2_500, 700][n % 4]!, client: `new-${n}` });
  requests.push({ at: 9_000, duration: 12_000, client: "report" });
  requests.push({ at: 4_000, duration: 60_000, client: "stream-1", stream: true });
  requests.push({ at: 8_000, duration: 60_000, client: "stream-2", stream: true });
  return requests;
}

/** Listen for as long as the balancer may still choose this instance, then allow the slowest request. */
export function drainPlan({ routingLag, slowestRequest, grace }: { routingLag: number; slowestRequest: number; grace: number }) {
  const limit = routingLag + slowestRequest;
  return limit < grace ? { listenFor: routingLag, limit } : null;
}

/** The events a client missed, or null when the oldest of them is no longer held. */
export function resumeAfter<E extends { id: number }>(held: E[], lastId: number): E[] | null {
  if (held.length > 0 && held[0]!.id > lastId + 1) return null;
  return held.filter((event) => event.id > lastId);
}
