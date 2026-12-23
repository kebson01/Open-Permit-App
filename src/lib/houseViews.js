/** lib/houseViews.js — the two house pictures and the outlines on them. */
import { FRONT_ZONES, BACK_ZONES } from "@/lib/houseZones";
import { partForZone } from "@/lib/houseParts";

export const HOUSE_VIEWS = {
  front: { label: "Front of house", src: "/property/FrontView.webp", w: 1375, h: 750, zones: FRONT_ZONES },
  back:  { label: "Back yard",      src: "/property/BackView.webp",  w: 1380, h: 768, zones: BACK_ZONES },
};

const IN_FRONT = ["shutters", "remodel", "screen", "pergola"];

/** Shoelace area and centroid, so a dot lands on the shape, not its box. */
function measure(points) {
  const pts = points.trim().split(/\s+/).map(p => p.split(",").map(Number));
  let area = 0, x = 0, y = 0;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross; x += (x1 + x2) * cross; y += (y1 + y2) * cross;
  });
  return { size: Math.abs(area / 2), x: x / (3 * area), y: y / (3 * area) };
}

/** A view's outlines, largest at the back so solar sits above the roof. */
export function zonesFor(viewId) {
  return HOUSE_VIEWS[viewId].zones
    .map(z => ({ ...z, part: z.spot ? { id: z.spot } : partForZone(z.label), ...measure(z.points) }))
    .filter(z => z.part)
    // These cover other parts whatever their size: shutters and the kitchen a
    // window, the screen the patio doors, the pergola the screen.
    .sort((a, b) => IN_FRONT.indexOf(a.part.id) - IN_FRONT.indexOf(b.part.id) || b.size - a.size);
}
