import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ORIGIN_CHECKS, PHISH_ORIGIN, TAKEN_OVER, phishing, replays, signInOrigins, subdomainPhish, type ChallengePolicy, type Factor } from "./webauthn-and-passkeys.js";

const USERS = 10_000;
const SIGN_INS = 1_000;
const REPLAYS = 200;

section(`MODEL: a phishing campaign sends ${USERS} users to ${PHISH_ORIGIN}, a look-alike of https://example.com`);
section("[1/3] Accounts taken over, by sign-in factor (12% visit; 60% of visitors type what they are asked for)");
const factors: Factor[] = ["password", "password and one-time code", "passkey"];
const phish = factors.map((f) => ({ f, ...phishing(mulberry32(75), USERS, f) }));
table(["sign-in factor", "visited the look-alike", "handed over a credential", "accounts taken over"], phish.map((p) => [p.f, p.visited, p.entered, p.takenOver]));

section(`[2/3] ${SIGN_INS} passkey sign-ins, 10% finished after the tab sat open 10-60 minutes; then ${REPLAYS} captured assertions are replayed`);
const policies: ChallengePolicy[] = ["signature only", "challenge checked, reusable, no expiry", "single-use challenge, 5-minute TTL"];
const rep = policies.map((p) => ({ p, ...replays(mulberry32(7_500), p, SIGN_INS, REPLAYS) }));
table(["server checks", "stale sign-ins accepted", "replayed assertions accepted"], rep.map((r) => [r.p, `${r.staleAccepted} of ${r.stale}`, `${r.replayAccepted} of ${REPLAYS}`]));

const [pw, otp, pk] = phish;
const origins = signInOrigins(mulberry32(750), SIGN_INS);
section(`[3/3] ${TAKEN_OVER} is taken over: ${pw!.entered} of the same ${pw!.visited} visitors approve the passkey prompt there; ${SIGN_INS} real sign-ins come from example.com, www, app and shop`);
const sub = ORIGIN_CHECKS.map((c) => ({ how: c.how, ...subdomainPhish(pw!.entered, origins, c) }));
table(["RP ID; origins the server accepts", "phished sign-ins accepted", "real sign-ins refused", "real sign-ins redirected"], sub.map((r) => [r.how, `${r.accepted} of ${pw!.entered}`, `${r.refused} of ${SIGN_INS}`, r.redirects]));
result([
  `of ${pw!.visited} users who reached the look-alike, ${pw!.takenOver} lost their account with a password, ${otp!.takenOver} with a password and one-time code relayed in real time, ${pk!.takenOver} with a passkey (the browser refused the rpId).`,
  `replayed assertions accepted: ${rep[0]!.replayAccepted} of ${REPLAYS} checking only the signature, ${rep[1]!.replayAccepted} with reusable challenges, ${rep[2]!.replayAccepted} with single-use 5-minute challenges, which also turn away ${rep[2]!.stale - rep[2]!.staleAccepted} stale sign-ins.`,
  `taken-over subdomain: accepting any subdomain let ${sub[0]!.accepted} of ${pw!.entered} phished sign-ins through; exactly https://example.com refused ${sub[1]!.refused} of ${SIGN_INS} real ones, a list written before shop launched ${sub[2]!.refused}, a list of every sign-in host ${sub[3]!.refused}; RP ID login.example.com let ${sub[4]!.accepted} through but redirected ${sub[4]!.redirects}.`,
]);
