import { useMemo, useState } from "react";
import { MapPin, ChevronDown } from "lucide-react";
import { useCities } from "@/hooks/useCities";
import { rememberCity } from "@/lib/permitTypes";
import { FRONT_ZONES, BACK_ZONES } from "@/lib/houseZones";
import { HOUSE_PARTS, partForZone } from "@/lib/houseParts";
import { C, F, T } from "@/lib/theme";
import PartAnswer from "./PartAnswer";

// `spots` places a dot by hand where a shape's centre falls on something else
// (the middle of the roof is a solar panel).
const VIEWS = {
  front: { label: "Front of house", src: "/property/FrontView.webp", w: 1375, h: 750, zones: FRONT_ZONES, spots: { roof: [880, 395] } },
  back:  { label: "Back yard",      src: "/property/BackView.webp",  w: 1380, h: 768, zones: BACK_ZONES, spots: { patio: [560, 700], pergola: [990, 455] } },
};

const toPairs = (points) => points.trim().split(/\s+/).map(p => p.split(",").map(Number));

/** Shoelace area and centroid, so the dot lands on the shape, not its box. */
function measure(points) {
  const pts = toPairs(points);
  let area = 0, x = 0, y = 0;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross; x += (x1 + x2) * cross; y += (y1 + y2) * cross;
  });
  return { size: Math.abs(area / 2), x: x / (3 * area), y: y / (3 * area) };
}

/** Zones back to front, largest first (so solar sits above roof), and one dot per part. */
function layOut(view) {
  const zones = view.zones
    .map(z => ({ ...z, part: partForZone(z.label), ...measure(z.points) }))
    .filter(z => z.part)
    // The pergola stands in front of the doors, whatever its size.
    .sort((a, b) => (a.part.id === "pergola") - (b.part.id === "pergola") || b.size - a.size);
  const parts = HOUSE_PARTS
    .map(part => {
      const zone = zones.find(z => z.part.id === part.id);
      if (!zone) return null;
      const [x, y] = view.spots[part.id] || [zone.x, zone.y];
      return { part, x, y };
    })
    .filter(Boolean);
  return { zones, parts };
}

/**
 * The house. Every part can be reached two ways: on the picture, or by name
 * in the buttons under it, because a window is a few pixels wide on a phone
 * and the picture means nothing to a screen reader.
 */
export default function HousePicker() {
  const { cities } = useCities();
  // No default city: silently answering with one city's rules is the mistake
  // this app has made before. Ask, then remember.
  const [city, setCity] = useState(() => sessionStorage.getItem("selectedCity") || "");
  const [viewId, setViewId] = useState("front");
  const [hover, setHover] = useState(null);
  const [open, setOpen] = useState(null);

  const view = VIEWS[viewId];
  const { zones, parts } = useMemo(() => layOut(view), [view]);
  const lit = open?.id || hover;

  const pickCity = (name) => { setCity(name); rememberCity(name); };

  return (
    <section style={{ background: C.brand }}>
      <div className="mx-auto max-w-[900px] px-4 pb-8 pt-7 md:pb-10 md:pt-10">
        <h1
          style={{
            color: "#ffffff", fontFamily: F.head, fontSize: "clamp(28px, 6vw, 40px)", fontWeight: 800,
            letterSpacing: "-0.02em", lineHeight: 1.1, textWrap: "balance",
          }}
        >
          What are you working on?
        </h1>
        <p className="mt-2" style={{ color: "#d4e2ef", fontFamily: F.body, fontSize: T.lead, lineHeight: 1.5 }}>
          Tap a part of the house to see what its permit needs.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_200px] sm:max-w-[280px]">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: C.brand }} aria-hidden="true" />
            <label htmlFor="home-city" className="sr-only">Your city</label>
            <select
              id="home-city"
              value={city}
              onChange={(e) => pickCity(e.target.value)}
              className="h-11 w-full cursor-pointer appearance-none pl-9 pr-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{ background: C.surface, color: C.ink, borderRadius: 10, fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}
            >
              <option value="" disabled>Choose your city</option>
              {city && !cities.some(c => c.name === city) && <option value={city}>{city}</option>}
              {cities.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: C.muted }} aria-hidden="true" />
          </div>

          <div className="flex flex-[1_1_240px] p-1 sm:max-w-[300px]" style={{ background: "rgba(255,255,255,0.14)", borderRadius: 10 }}>
            {Object.entries(VIEWS).map(([id, v]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setViewId(id); setHover(null); }}
                aria-pressed={viewId === id}
                className="h-9 flex-1 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                style={{
                  background: viewId === id ? C.surface : "transparent",
                  color: viewId === id ? C.brand : "#ffffff",
                  borderRadius: 7, fontFamily: F.head, fontSize: T.small, fontWeight: 700,
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-3 overflow-hidden" style={{ aspectRatio: `${view.w} / ${view.h}`, borderRadius: 14, background: C.brandInk }}>
          <img src={view.src} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
          {/* The named buttons below are the accessible route to the same answers. */}
          <svg viewBox={`0 0 ${view.w} ${view.h}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
            {zones.map(z => {
              const on = lit === z.part.id;
              return (
                <polygon
                  key={z.id}
                  points={z.points}
                  data-part={z.part.id}
                  fill={on ? "rgba(255,255,255,0.38)" : "transparent"}
                  stroke={on ? "#ffffff" : "transparent"}
                  strokeWidth={5}
                  strokeLinejoin="round"
                  style={{ cursor: "pointer", pointerEvents: "all", transition: "fill 0.15s" }}
                  onClick={() => setOpen(z.part)}
                  onMouseEnter={() => setHover(z.part.id)}
                  onMouseLeave={() => setHover(null)}
                />
              );
            })}
          </svg>
          {/* The hit area is wider than the dot, for fingers. */}
          {parts.map(({ part, x, y }) => (
            <span
              key={part.id}
              aria-hidden="true"
              data-dot={part.id}
              onClick={() => setOpen(part)}
              onMouseEnter={() => setHover(part.id)}
              onMouseLeave={() => setHover(null)}
              className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center md:h-9 md:w-9"
              style={{ left: `${(x / view.w) * 100}%`, top: `${(y / view.h) * 100}%` }}
            >
              <span
                className="h-3.5 w-3.5 rounded-full md:h-5 md:w-5"
                style={{
                  background: lit === part.id ? C.ok : "#ffffff",
                  border: `3px solid ${lit === part.id ? "#ffffff" : C.brand}`,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.45)",
                }}
              />
            </span>
          ))}
        </div>

        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Parts of the house">
          {parts.map(({ part }) => (
            <li key={part.id}>
              <button
                type="button"
                onClick={() => setOpen(part)}
                onMouseEnter={() => setHover(part.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(part.id)}
                onBlur={() => setHover(null)}
                className="h-11 px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                style={{
                  background: lit === part.id ? C.surface : "rgba(255,255,255,0.12)",
                  color: lit === part.id ? C.brand : "#ffffff",
                  border: "1px solid rgba(255,255,255,0.3)", borderRadius: 999,
                  fontFamily: F.head, fontSize: T.body, fontWeight: 700,
                }}
              >
                {part.label}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {open && (
        <PartAnswer
          key={open.id}
          part={open}
          city={city}
          cities={cities}
          onCity={pickCity}
          onClose={() => { setOpen(null); setHover(null); }}
        />
      )}
    </section>
  );
}
