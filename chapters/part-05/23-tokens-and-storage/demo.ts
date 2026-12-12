import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  SCHEMES,
  createBrowserStorage,
  httpOnlyBlocksJsAccess,
  incidents,
  theftHours,
} from "./tokens-and-storage.js";

const ls = createBrowserStorage();
ls.localStorageSet("access_token", "tok_ls_secret");

const cookieJar = createBrowserStorage();
cookieJar.setCookie({
  name: "session",
  value: "tok_cookie_secret",
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
});

const xssLs = ls.xssExfiltrate(["access_token"]);
const xssCookie = cookieJar.xssExfiltrate([]);
const lsStolen = xssLs.localStorage.access_token !== undefined;
const cookieStolen = xssCookie.cookies.includes("tok_cookie_secret");
const blocked = httpOnlyBlocksJsAccess(cookieJar, "session");

section("SIMULATION: XSS tries to steal session credentials");
section("[1/3] localStorage token vs httpOnly cookie");
table(
  ["store", "XSS can read?", "detail"],
  [
    ["localStorage access_token", String(lsStolen), lsStolen ? "100%" : "0%"],
    ["httpOnly session cookie", String(cookieStolen), blocked ? "blocked by httpOnly" : "leaked"],
  ],
);
section("[2/3] What changed");
section("  Page JS can read localStorage — XSS exfils the bearer token.");
section("  httpOnly cookies are invisible to document.cookie in the model.");
section("[3/3] Four session designs: sign-ins a month against 10,000 thefts of each kind");
const xs = incidents(mulberry32(23), 10_000);
const designs = SCHEMES.map((x) => ({ how: x.how, ...theftHours(xs, x) }));
table(
  ["session design", "sign-ins a month", "attacker hours after XSS copies what script can read", "attacker hours after malware copies the profile"],
  designs.map((r) => [r.how, String(r.signIns), String(r.xssH), String(r.diskH)]),
);
result([
  `localStorage stolen=${lsStolen}; httpOnly stolen=${cookieStolen}; document.cookie blocked=${blocked}.`,
  "XSS reads localStorage tokens; cannot read httpOnly cookies via the JS API.",
  `after an XSS copy, a localStorage JWT gave ${designs[0]!.xssH} h, an in-memory token ${designs[1]!.xssH} h, HttpOnly cookies ${designs[2]!.xssH}; after malware copied the profile, the 30-day cookie gave ${designs[2]!.diskH} h and the 8 h BFF session ${designs[3]!.diskH} h, at ${designs[3]!.signIns} sign-ins a month against ${designs[2]!.signIns}.`,
]);
