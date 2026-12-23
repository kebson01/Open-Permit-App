import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, X } from "lucide-react";
import HousePicture from "@/components/house/HousePicture";
import { HOUSE_VIEWS } from "@/lib/houseViews";
import { spotsFor } from "@/lib/houseSpots";
import { C, F, T, RADIUS } from "@/lib/theme";

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The home page's house with a spot for every permit it can show.
 *
 * Beside the picture is the same set of spots by name; choosing one there or
 * on the picture swaps that panel for the city's permits for it.
 */
export default function DetailedHouse({ permits, permitUrl, viewId, spotId, onView, onSpot }) {
  const [hover, setHover] = useState(null);
  const spots = useMemo(() => spotsFor(permits), [permits]);
  const chosen = spots.find(s => s.id === spotId) || null;
  // Linked to a spot that's only on the other side: turn the house around.
  const view = chosen && !chosen[viewId] ? (chosen.front ? "front" : "back") : viewId;
  const dots = useMemo(
    () => spots.filter(s => s[view]).map(s => ({ id: s.id, label: s.label, nameBelow: s.nameBelow, x: s[view][0], y: s[view][1] })),
    [spots, view]
  );
  if (spots.length === 0) return null;

  return (
    <section aria-label="Permits by part of the house" className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4">
      <div>
        <div className="mb-3 flex max-w-[320px] p-1" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: 10 }}>
          {Object.entries(HOUSE_VIEWS).map(([id, v]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setHover(null); onView(id); }}
              aria-pressed={view === id}
              className="h-10 flex-1 px-2 focus-visible:outline-none focus-visible:ring-2"
              style={{
                background: view === id ? C.brand : "transparent", color: view === id ? "#ffffff" : C.muted,
                borderRadius: 7, fontFamily: F.head, fontSize: T.small, fontWeight: 700,
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        <HousePicture viewId={view} dots={dots} lit={hover || chosen?.id} onHover={setHover} onPick={onSpot} showLabel small />
      </div>

      {/* Positioned inside its column so a long list scrolls instead of
          making the row taller than the picture. */}
      <div className="relative mt-3 lg:mt-0">
        <div
          className="flex flex-col overflow-hidden lg:absolute lg:inset-0"
          style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}
        >
          {chosen ? (
            <>
              <div className="flex items-center gap-2 py-1.5 pl-4 pr-1.5" style={{ borderBottom: `1px solid ${C.line}` }}>
                <h2 className="min-w-0 flex-1" role="status" style={{ fontFamily: F.head, fontSize: T.lead, fontWeight: 800, lineHeight: 1.25 }}>{chosen.label}</h2>
                <button type="button" onClick={() => onSpot("")} aria-label="Back to all parts" className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: C.muted }}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="px-4 py-3" style={{ background: C.brandSoft, borderBottom: `1px solid ${C.line}`, fontSize: T.small, lineHeight: 1.5 }}>
                <span style={{ fontWeight: 700 }}>What it covers: </span>{chosen.jobs}
              </p>
              <ul className="lg:overflow-y-auto">
                {chosen.permits.map((p, i) => (
                  <li key={p.id || p.name} style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
                    <Link to={permitUrl(p)} className="flex items-center gap-2 px-4 py-3.5 no-underline transition-colors hover:bg-[#f7f9fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset">
                      <span className="min-w-0 flex-1">
                        <span className="block" style={{ color: C.muted, fontSize: T.caption }}>Ask the city for</span>
                        <span className="block" style={{ color: C.ink, fontFamily: F.head, fontSize: T.body, fontWeight: 700, lineHeight: 1.35 }}>{p.name}</span>
                        {p.description && <span className="mt-0.5 block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.45 }}>{p.description}</span>}
                        <span className="mt-1 block" style={{ color: C.muted, fontSize: T.caption }}>
                          {count(p.documents_needed.length, "document")} · {count(p.inspections_required.length, "inspection")}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <h2 className="px-4 pb-1 pt-3" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 800 }}>
                Tap a dot, or pick a part
              </h2>
              <ul className="flex gap-2 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] lg:block lg:overflow-y-auto lg:px-2 lg:[scrollbar-width:thin]">
                {dots.map(d => (
                  <li key={d.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => onSpot(d.id)}
                      onMouseEnter={() => setHover(d.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(d.id)}
                      onBlur={() => setHover(null)}
                      className="h-10 whitespace-nowrap rounded-full border border-[#dde4eb] px-3.5 text-left focus-visible:outline-none focus-visible:ring-2 lg:h-9 lg:w-full lg:rounded-lg lg:border-0 lg:px-2"
                      style={{ background: hover === d.id ? C.brandSoft : C.surface, color: C.ink, fontSize: T.small, fontWeight: 600 }}
                    >
                      {d.label}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
