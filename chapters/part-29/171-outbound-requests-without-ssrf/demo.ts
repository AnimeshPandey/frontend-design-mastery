import { result, section, table } from "../../../lib/demo-format.js";
import {
  createFakeNetwork,
  createResolveThenFetcher,
  createSafeFetcher,
  createStringCheckFetcher,
  isPublic,
  type Fetcher,
  type Network,
} from "./outbound-requests-without-ssrf.js";

const PUBLIC = "93.184.215.14";
const world = () =>
  createFakeNetwork(
    {
      "blog.example.com": [[PUBLIC]],
      "intranet.attacker.example": [["10.0.0.5"]],
      "redirect.attacker.example": [[PUBLIC]],
      "rebind.attacker.example": [[PUBLIC], ["127.0.0.1"]],
    },
    { "redirect.attacker.example": { status: 302, location: "http://127.0.0.1/admin", body: "" } },
  );

const addresses: [string, string][] = [
  ["an ordinary page", "http://blog.example.com/post"],
  ["cloud metadata address", "http://169.254.169.254/latest/"],
  ["localhost written as one number", "http://2130706433/"],
  ["a name that points inside", "http://intranet.attacker.example/"],
  ["a page that redirects inside", "http://redirect.attacker.example/"],
  ["a name that changes its answer", "http://rebind.attacker.example/"],
];

const designs: [string, (net: Network) => Fetcher][] = [
  ["bad words", createStringCheckFetcher],
  ["resolve then fetch", createResolveThenFetcher],
  ["check every hop", createSafeFetcher],
];

function outcome(make: (net: Network) => Fetcher, url: string): string {
  try {
    return isPublic(make(world())(url).address) ? "public page" : "GOT INSIDE";
  } catch {
    return "refused";
  }
}

section("what each design lets a user fetch");
table(
  ["address the user gives", ...designs.map(([name]) => name)],
  addresses.map(([label, url]) => [label, ...designs.map(([, make]) => outcome(make, url))]),
);

const got = (make: (net: Network) => Fetcher) => addresses.filter(([, url]) => outcome(make, url) === "GOT INSIDE").length;
const [words, resolveFirst, safe] = designs.map(([, make]) => got(make));
result([
  `Of five attacks, the word list lets ${words} through and resolving first lets ${resolveFirst} through.`,
  `Checking every hop and connecting to the checked address lets ${safe} through.`,
]);
