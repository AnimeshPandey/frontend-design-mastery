import { result, section, table } from "../lib/demo-format.js";
import {
  createBrowserStorage,
  httpOnlyBlocksJsAccess,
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
section("[3/3] What the numbers mean");
section("  Token placement decides whether XSS becomes full account takeover.");
result([
  `localStorage stolen=${lsStolen}; httpOnly stolen=${cookieStolen}; document.cookie blocked=${blocked}.`,
  "XSS reads localStorage tokens; cannot read httpOnly cookies via the JS API.",
]);
