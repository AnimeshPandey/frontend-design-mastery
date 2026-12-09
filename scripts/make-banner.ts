/**
 * Regenerates assets/banner.svg (palette from the curriculum spec).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BG = "#0B0D10";
const PANEL = "#12151A";
const LINE = "#262B33";
const TEXT = "#ECE8E1";
const MUTED = "#8B919B";
const AMBER = "#FFB224";
const CORAL = "#FF5A4E";
const TEAL = "#3DD6C3";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="220" viewBox="0 0 800 220" role="img" aria-label="frontend-design-mastery banner">
  <rect width="800" height="220" fill="${BG}"/>
  <text x="40" y="78" fill="${TEXT}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="36" font-weight="700">frontend-design-mastery</text>
  <text x="40" y="118" fill="${MUTED}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="18">Run the trade-offs. Cite the numbers.</text>
  <rect x="40" y="150" width="120" height="28" rx="6" fill="${PANEL}" stroke="${TEAL}"/>
  <text x="100" y="169" text-anchor="middle" fill="${TEAL}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="12">41 chapters</text>
  <rect x="176" y="150" width="100" height="28" rx="6" fill="${PANEL}" stroke="${AMBER}"/>
  <text x="226" y="169" text-anchor="middle" fill="${AMBER}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="12">4 designs</text>
  <rect x="292" y="150" width="100" height="28" rx="6" fill="${PANEL}" stroke="${CORAL}"/>
  <text x="342" y="169" text-anchor="middle" fill="${CORAL}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="12">11 mocks</text>
  <rect x="640" y="40" width="120" height="140" rx="10" fill="${PANEL}" stroke="${LINE}"/>
  <text x="700" y="90" text-anchor="middle" fill="${MUTED}" font-size="11" font-family="ui-monospace,monospace">RESULT</text>
  <text x="700" y="120" text-anchor="middle" fill="${TEAL}" font-size="14" font-family="ui-monospace,monospace">23 nodes</text>
  <text x="700" y="145" text-anchor="middle" fill="${MUTED}" font-size="11" font-family="ui-monospace,monospace">not 50,000</text>
</svg>
`;

const root = resolve(import.meta.dirname, "..");
mkdirSync(resolve(root, "assets"), { recursive: true });
writeFileSync(resolve(root, "assets/banner.svg"), svg);
console.log("Wrote assets/banner.svg");
