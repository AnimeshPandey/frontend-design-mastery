import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { signIns, xssAftermath, type Storage } from "./oauth-oidc-pkce-for-spas.js";

const FLOWS = 10_000;
const P_INTERCEPT = 0.01;
const P_FORGED = 0.01;
const INCIDENTS = 1_000;

section(`MODEL: ${FLOWS} sign-ins with the authorization code flow; ${P_INTERCEPT * 100}% of codes are intercepted, ${P_FORGED * 100}% of users are sent a forged callback`);
section("[1/2] What the attacker gets, by what the single-page app checks");
const clients = [
  { name: "neither", c: { pkce: false, state: false } },
  { name: "state only", c: { pkce: false, state: true } },
  { name: "PKCE only", c: { pkce: true, state: false } },
  { name: "PKCE and state", c: { pkce: true, state: true } },
].map(({ name, c }) => ({ name, ...signIns(mulberry32(73), c, FLOWS, P_INTERCEPT, P_FORGED) }));
table(
  ["client", "codes intercepted", "redeemed by the attacker", "forged callbacks", "victims signed in as the attacker"],
  clients.map((x) => [x.name, x.intercepted, x.attackerRedeemed, x.forged, x.forgedAccepted]),
);

section(`[2/2] ${INCIDENTS} cross-site scripting incidents: where the tokens live decides what leaves the page`);
const stores: Storage[] = ["localStorage, refresh token lasts 30 days", "memory, rotating refresh token, 24 h limit", "backend-for-frontend, HttpOnly session cookie"];
const xss = stores.map((s) => ({ s, ...xssAftermath(mulberry32(7_300), s, INCIDENTS) }));
table(["where tokens live", "incidents that exfiltrate a refresh token", "attacker access after the script is gone (mean)"], xss.map((x) => [x.s, x.exfiltrated, `${x.meanHours.toFixed(1)} h`]));

const [none, stateOnly, pkceOnly, both] = clients;
result([
  `intercepted codes redeemed by the attacker: ${stateOnly!.attackerRedeemed} of ${stateOnly!.intercepted} without PKCE, ${pkceOnly!.attackerRedeemed} with it; forged callbacks accepted: ${none!.forgedAccepted} of ${none!.forged} with neither check, ${stateOnly!.forgedAccepted} with state, ${pkceOnly!.forgedAccepted} with PKCE, ${both!.forgedAccepted} with both.`,
  `after an XSS incident the attacker keeps access for ${xss[0]!.meanHours.toFixed(1)} h with tokens in localStorage, ${xss[1]!.meanHours.toFixed(1)} h with rotating refresh tokens, ${xss[2]!.meanHours.toFixed(1)} h behind a backend-for-frontend.`,
]);
