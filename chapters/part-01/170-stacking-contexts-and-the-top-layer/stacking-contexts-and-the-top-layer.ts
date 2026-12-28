/** A small model of which element is painted over which. Boxes only, no text or floats. */
export interface Box {
  name: string;
  position?: "static" | "relative" | "absolute" | "fixed" | "sticky";
  zIndex?: number;
  opacity?: number;
  transform?: boolean;
  isolate?: boolean;
  /** Set for an open modal dialog or popover: the order in which it was opened. */
  topLayer?: number;
  children?: Box[];
}

const positioned = (box: Box) => box.position !== undefined && box.position !== "static";

/** Why this box starts its own stacking context, or undefined if it does not. */
export function contextReason(box: Box): string | undefined {
  if (box.topLayer !== undefined) return "top layer";
  if (box.position === "fixed" || box.position === "sticky") return `position: ${box.position}`;
  if (positioned(box) && box.zIndex !== undefined) return "positioned with a z-index";
  if (box.opacity !== undefined && box.opacity < 1) return "opacity below 1";
  if (box.transform) return "transform";
  if (box.isolate) return "isolation: isolate";
  return undefined;
}

/** z-index counts only on positioned boxes. Flex and grid items are not in this model. */
const level = (box: Box) => (positioned(box) ? (box.zIndex ?? 0) : 0);

interface Layers {
  negative: Box[];
  flow: Box[];
  zero: Box[];
  positive: Box[];
}

/** Sort the descendants of one painting group into the layers of the current context. */
function collect(box: Box, layers: Layers, flow: Box[]) {
  for (const child of box.children ?? []) {
    // A top layer box is painted by itself, after the page.
    if (child.topLayer !== undefined) continue;
    if (contextReason(child)) {
      const z = level(child);
      (z < 0 ? layers.negative : z > 0 ? layers.positive : layers.zero).push(child);
    } else if (positioned(child)) {
      // Painted at level 0 with its own flow content. Its positioned descendants join the parent context.
      layers.zero.push(child);
      collect(child, layers, []);
    } else {
      flow.push(child);
      collect(child, layers, flow);
    }
  }
}

/** The boxes that travel with a positioned box that has no context of its own. */
function ownFlow(box: Box): string[] {
  return (box.children ?? [])
    .filter((child) => child.topLayer === undefined && !positioned(child) && !contextReason(child))
    .flatMap((child) => [child.name, ...ownFlow(child)]);
}

function paintContext(box: Box): string[] {
  const layers: Layers = { negative: [], flow: [], zero: [], positive: [] };
  collect(box, layers, layers.flow);
  const byLevel = (a: Box, b: Box) => level(a) - level(b);
  const whole = (child: Box) => (contextReason(child) ? paintContext(child) : [child.name, ...ownFlow(child)]);
  return [
    box.name,
    ...layers.negative.sort(byLevel).flatMap(whole),
    ...layers.flow.map((child) => child.name),
    ...layers.zero.flatMap(whole),
    ...layers.positive.sort(byLevel).flatMap(whole),
  ];
}

/** The top layer is one list, in the order of opening, however the boxes are nested. */
const inTopLayer = (box: Box): Box[] =>
  (box.children ?? []).flatMap((child) => [...(child.topLayer !== undefined ? [child] : []), ...inTopLayer(child)]);

/** Every box, from the one painted first (underneath) to the one painted last (on top). */
export function paintOrder(root: Box): string[] {
  const top = inTopLayer(root).sort((a, b) => a.topLayer! - b.topLayer!);
  return [root, ...top].flatMap(paintContext);
}

export const isAbove = (root: Box, a: string, b: string) => {
  const order = paintOrder(root);
  return order.indexOf(a) > order.indexOf(b);
};

/** The stacking contexts around a box, outermost first. Its z-index only counts inside the last one. */
export function contextsAround(root: Box, name: string): { name: string; reason: string }[] {
  const walk = (box: Box, chain: { name: string; reason: string }[]): { name: string; reason: string }[] | undefined => {
    for (const child of box.children ?? []) {
      // A box in the top layer leaves every context around it behind.
      const outer = child.topLayer !== undefined ? [] : chain;
      if (child.name === name) return outer;
      const reason = contextReason(child);
      const found = walk(child, reason ? [...outer, { name: child.name, reason }] : outer);
      if (found) return found;
    }
    return undefined;
  };
  return walk(root, [{ name: root.name, reason: "root" }]) ?? [];
}

export function deciders(root: Box, a: string, b: string): [string, string] {
  const chain = (name: string) => [...contextsAround(root, name).map((context) => context.name), name];
  const [left, right] = [chain(a), chain(b)];
  let i = 0;
  while (i < left.length - 1 && i < right.length - 1 && left[i] === right[i]) i++;
  // A context and a box inside it: the box is compared with the context's own background.
  if (left[i] === right[i]) return [a, b];
  return [left[i]!, right[i]!];
}

export function deadZIndexes(root: Box): string[] {
  const own = root.zIndex !== undefined && (root.position === undefined || root.position === "static") ? [root.name] : [];
  return [...own, ...(root.children ?? []).flatMap(deadZIndexes)];
}
