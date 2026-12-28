import { BlockList, isIP } from "node:net";

export type Answer = { status: number; location?: string; body: string };

/** The two things a fetch needs from the outside world. Passed in, so that attacks can be replayed. */
export type Network = {
  resolve(host: string): string[];
  request(address: string, url: URL): Answer;
};

export type Fetched = Answer & { address: string };
export type Fetcher = (input: string) => Fetched;

export class Refused extends Error {}

// IPv4: refuse every range that is not an ordinary public one.
const REFUSED = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
  ["168.63.129.16", 32], // public in form, used inside Azure
] as const) REFUSED.addSubnet(address, bits, "ipv4");

// IPv6: allow only global unicast, then refuse the special ranges inside it.
const GLOBAL_V6 = new BlockList();
GLOBAL_V6.addSubnet("2000::", 3, "ipv6");
for (const [address, bits] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) REFUSED.addSubnet(address, bits, "ipv6");

/** True only for an address that is not on this machine or a private or special network. */
export function isPublic(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !REFUSED.check(address, "ipv4");
  if (family === 6) return GLOBAL_V6.check(address, "ipv6") && !REFUSED.check(address, "ipv6");
  return false;
}

function lookup(net: Network, url: URL): string[] {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return isIP(host) ? [host] : net.resolve(host);
}

const redirects = (answer: Answer) => answer.status >= 300 && answer.status < 400 && answer.location !== undefined;

/** What `fetch` does by default: look the name up, connect, follow redirects. */
function follow(net: Network, url: URL, hops = 0): Fetched {
  const address = lookup(net, url)[0] ?? "";
  const answer = net.request(address, url);
  if (redirects(answer) && hops < 5) return follow(net, new URL(answer.location!, url), hops + 1);
  return { ...answer, address };
}

/** First design: look for bad words in the address. */
export function createStringCheckFetcher(net: Network): Fetcher {
  return (input) => {
    if (/localhost|127\.0\.0\.1|192\.168\./.test(input)) throw new Refused("blocked word");
    return follow(net, new URL(input));
  };
}

/** Second design: resolve the name and check the result, then fetch by name. */
export function createResolveThenFetcher(net: Network): Fetcher {
  return (input) => {
    const url = new URL(input);
    if (!lookup(net, url).every(isPublic)) throw new Refused("private address");
    return follow(net, url);
  };
}

/** Third design: check every hop, and connect to the address that was checked. */
export function createSafeFetcher(net: Network, { maxHops = 3 } = {}): Fetcher {
  return (input) => {
    let url = new URL(input);
    for (let hop = 0; hop <= maxHops; hop++) {
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Refused("scheme");
      if (url.username !== "" || url.password !== "") throw new Refused("credentials in the address");
      if (url.port !== "") throw new Refused("unusual port");
      const addresses = lookup(net, url);
      if (addresses.length === 0 || !addresses.every(isPublic)) throw new Refused("private address");
      const address = addresses[0]!;
      const answer = net.request(address, url); // no second lookup
      if (!redirects(answer)) return { ...answer, address };
      url = new URL(answer.location!, url);
    }
    throw new Refused("too many redirects");
  };
}

/**
 * A network for tests and the demo. Each name has a list of answers, one for each lookup,
 * and the last one repeats. Every internal address answers with a secret.
 */
export function createFakeNetwork(names: Record<string, string[][]>, pages: Record<string, Answer> = {}): Network {
  const asked = new Map<string, number>();
  return {
    resolve(host) {
      const answers = names[host] ?? [];
      const turn = asked.get(host) ?? 0;
      asked.set(host, turn + 1);
      return answers[Math.min(turn, answers.length - 1)] ?? [];
    },
    request(address, url) {
      if (!isPublic(address)) return { status: 200, body: "internal secret" };
      return pages[url.hostname] ?? { status: 200, body: "a public page" };
    },
  };
}

/** Challenge 1: only https, only an exact host from the list, only public addresses, on every hop. */
export function createAllowlistFetcher(net: Network, hosts: string[], maxHops = 3): Fetcher {
  const allowed = new Set(hosts);
  return (input) => {
    let url = new URL(input);
    for (let hop = 0; hop <= maxHops; hop++) {
      if (url.protocol !== "https:") throw new Refused("scheme");
      if (url.username !== "" || url.password !== "" || url.port !== "") throw new Refused("address");
      if (!allowed.has(url.hostname)) throw new Refused("host not on the list");
      const addresses = lookup(net, url);
      if (addresses.length === 0 || !addresses.every(isPublic)) throw new Refused("private address");
      const address = addresses[0]!;
      const answer = net.request(address, url);
      if (!redirects(answer)) return { ...answer, address };
      url = new URL(answer.location!, url);
    }
    throw new Refused("too many redirects");
  };
}

/** Challenge 2: collect a body, and stop as soon as it is too big. */
export async function readAtMost(chunks: AsyncIterable<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of chunks) {
    size += chunk.length;
    if (size > maxBytes) throw new Refused("body too large"); // leaving the loop closes the source
    parts.push(chunk);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.length;
  }
  return body;
}
