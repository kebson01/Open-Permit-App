import { useMemo, useState } from "react";
import { MapPin, ChevronDown } from "lucide-react";
import { useCities } from "@/hooks/useCities";
import { rememberCity } from "@/lib/permitTypes";
import { HOUSE_VIEWS, zonesFor } from "@/lib/houseViews";
import { HOUSE_PARTS } from "@/lib/houseParts";
import HousePicture from "@/components/house/HousePicture";
import { C, F, T } from "@/lib/theme";
import PartAnswer from "./PartAnswer";

// Dots placed by hand where a shape's centre falls on something else
// (the middle of the roof is a solar panel, and of the garage a water heater).
const SPOTS = {
  front: { roof: [880, 395], garage: [300, 423], windows: [425, 322] },
  back:  { patio: [560, 700], pergola: [990, 455] },
};

// On desktop the house is the whole first screen: as wide as it can be with
// the picture, title and buttons all still in view. On short screens it stops
// shrinking at 868px, and the title and buttons keep room for one row each.
const PICTURE = "max(868px, min(1552px, calc((100vh - 300px) * 1.83)))";
const WIDTH = `max(1130px, calc(${PICTURE} + 48px))`;

// Traced for All permits, but only a few cities list a plain plumbing permit.
const NOT_ON_HOME = "plumbing";

/** One dot per part that is traced in this view. */
function dotsFor(viewId) {
  const zones = zonesFor(viewId);
  return HOUSE_PARTS
    .filter(part => part.id !== NOT_ON_HOME)
    .map(part => {
      const zone = zones.find(z => z.part.id === part.id);
      if (!zone) return null;
      const [x, y] = SPOTS[viewId][part.id] || [zone.x, zone.y];
      return { id: part.id, label: part.label, part, x, y };
    })
    .filter(Boolean);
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

  const parts = useMemo(() => dotsFor(viewId), [viewId]);
  const lit = open?.id || hover;

  const pickCity = (name) => { setCity(name); rememberCity(name); };

  return (
    <section className="lg:flex lg:min-h-[calc(100vh-64px)] lg:flex-col lg:justify-center" style={{ background: C.brand }}>
      <div className="mx-auto flex w-full flex-col px-4 pb-8 pt-7 md:px-6 lg:pb-2 lg:pt-5" style={{ maxWidth: WIDTH }}>
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-6">
          <div>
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
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-0 lg:w-[460px] lg:shrink-0">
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
              {Object.entries(HOUSE_VIEWS).map(([id, v]) => (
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
        </div>

        {/* The named buttons below are the accessible route to the same answers. */}
        <HousePicture
          viewId={viewId}
          dots={parts}
          lit={lit}
          onHover={setHover}
          onPick={(id) => setOpen(parts.find(d => d.id === id).part)}
          className="mx-auto mt-3 w-full lg:order-2"
          style={{ maxWidth: PICTURE }}
        />

        <ul className="mt-3 flex flex-wrap gap-2 lg:order-1 lg:mt-4 lg:gap-1.5" aria-label="Parts of the house">
          {parts.map(({ part }) => (
            <li key={part.id}>
              <button
                type="button"
                onClick={() => setOpen(part)}
                onMouseEnter={() => setHover(part.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(part.id)}
                onBlur={() => setHover(null)}
                className="h-11 px-4 text-[15px] transition-colors lg:px-3 lg:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                style={{
                  background: lit === part.id ? C.surface : "rgba(255,255,255,0.12)",
                  color: lit === part.id ? C.brand : "#ffffff",
                  border: "1px solid rgba(255,255,255,0.3)", borderRadius: 999,
                  fontFamily: F.head, fontWeight: 700,
                }}
              >
                {part.label}
              </button>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={(e) => {
            const { bottom } = e.currentTarget.closest("section").getBoundingClientRect();
            window.scrollBy({ top: bottom - 64, behavior: "smooth" }); // 64: the sticky header
          }}
          className="mx-auto hidden h-11 items-center gap-1.5 px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:order-3 lg:flex"
          style={{ color: "#ffffff", fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}
        >
          Look up a property and more <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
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
