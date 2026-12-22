import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { SILENT_SIGN_IN, signIns, silentSignIn, xssAftermath, type Storage } from "./oauth-oidc-pkce-for-spas.js";

const FLOWS = 10_000;
const P_INTERCEPT = 0.01;
const P_FORGED = 0.01;
const INCIDENTS = 1_000;

section(`MODEL: ${FLOWS} sign-ins with the authorization code flow; ${P_INTERCEPT * 100}% of codes are intercepted, ${P_FORGED * 100}% of users are sent a forged callback`);
section("[1/3] What the attacker gets, by what the single-page app checks");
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

section(`[2/3] ${INCIDENTS} cross-site scripting incidents: where the tokens live decides what leaves the page`);
const stores: Storage[] = ["localStorage, refresh token lasts 30 days", "memory, rotating refresh token, 24 h limit", "backend-for-frontend, HttpOnly session cookie"];
const xss = stores.map((s) => ({ s, ...xssAftermath(mulberry32(7_300), s, INCIDENTS) }));
table(["where tokens live", "incidents that exfiltrate a refresh token", "attacker access after the script is gone (mean)"], xss.map((x) => [x.s, x.exfiltrated, `${x.meanHours.toFixed(1)} h`]));

section(`[3/3] The same ${INCIDENTS} incidents, but the script also runs its own silent sign-in in a hidden iframe`);
const silent = SILENT_SIGN_IN.map((c) => ({ how: c.how, ...silentSignIn(mulberry32(7_300), c, INCIDENTS) }));
table(
  ["where tokens live", "silent sign-ins that give the script its own tokens", "attacker access, copying only (mean)", "attacker access, with its own sign-in (mean)"],
  silent.map((x) => [x.how, x.ownTokens, `${x.copiedHours.toFixed(1)} h`, `${x.signInHours.toFixed(1)} h`]),
);

const [none, stateOnly, pkceOnly, both] = clients;
result([
  `intercepted codes redeemed by the attacker: ${stateOnly!.attackerRedeemed} of ${stateOnly!.intercepted} without PKCE, ${pkceOnly!.attackerRedeemed} with it; forged callbacks accepted: ${none!.forgedAccepted} of ${none!.forged} with neither check, ${stateOnly!.forgedAccepted} with state, ${pkceOnly!.forgedAccepted} with PKCE, ${both!.forgedAccepted} with both.`,
  `after an XSS incident the attacker keeps access for ${xss[0]!.meanHours.toFixed(1)} h with tokens in localStorage, ${xss[1]!.meanHours.toFixed(1)} h with rotating refresh tokens, ${xss[2]!.meanHours.toFixed(1)} h behind a backend-for-frontend.`,
  `a script that signs in for itself keeps ${silent[1]!.signInHours.toFixed(1)} h with rotating refresh tokens (${silent[1]!.copiedHours.toFixed(1)} h copying only) and ${silent[2]!.signInHours.toFixed(1)} h with DPoP (${silent[2]!.copiedHours.toFixed(1)} h), against ${silent[3]!.signInHours.toFixed(1)} h behind a token-mediating backend and ${silent[4]!.signInHours.toFixed(1)} h behind a backend-for-frontend.`,
]);
