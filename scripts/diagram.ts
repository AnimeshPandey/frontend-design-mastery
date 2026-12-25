const XS = [40, 280, 540];
const WIDTHS = [180, 200, 200];
const ACCENTS = ["#FFB224", "#FFB224", "#3DD6C3"];
// 6.1:1 on the background; arrows carry the meaning, so WCAG 1.4.11 asks 3:1.
const ARROW = "#8B919B";
const FONT = 'font-family="ui-sans-serif,system-ui,sans-serif"';
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export const diagramDescription = (boxes: string[]) => boxes.join(", then ");
export const diagramAlt = (boxes: string[]) => `Diagram: ${diagramDescription(boxes)}`;

export const diagramBoxes = (svg: string) =>
  [...svg.matchAll(/<text x="[\d.]+" y="104\.0"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&"));

export function diagramSvg(heading: string, boxes: string[]): string {
  const parts = boxes.map((label, i) => {
    const x = XS[i]!;
    const w = WIDTHS[i]!;
    const box = `<rect x="${x}" y="60" width="${w}" height="80" rx="6" fill="#12151A" stroke="#262B33"/><rect x="${x}" y="60" width="4" height="80" rx="2" fill="${ACCENTS[i]}"/><text x="${(x + w / 2).toFixed(1)}" y="104.0" text-anchor="middle" fill="#ECE8E1" ${FONT} font-size="13">${esc(label)}</text>`;
    const arrow = i < boxes.length - 1 ? `\n  <path d="M${x + w + 10},100 L${XS[i + 1]! - 10},100" stroke="${ARROW}" stroke-width="1.5" marker-end="url(#arrow)"/>` : "";
    return box + arrow;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="220" viewBox="0 0 800 220" role="img" aria-label="${esc(`${heading}: ${diagramDescription(boxes)}`)}">
  <defs>
    <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
      <path d="M0,0 L6,3 L0,6 Z" fill="${ARROW}"/>
    </marker>
  </defs>
  <rect width="800" height="220" fill="#0B0D10"/>

  <text x="24" y="28" fill="#8B919B" font-size="12" ${FONT}>${esc(heading)}</text>
  ${parts.join("\n  ")}

</svg>
`;
}
