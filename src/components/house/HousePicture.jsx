import { useMemo } from "react";
import { HOUSE_VIEWS, zonesFor } from "@/lib/houseViews";
import { C } from "@/lib/theme";

/**
 * A house picture you can tap: traced outlines plus one dot per part.
 *
 * Used by the home page (a dozen common parts) and All permits (every permit
 * the city issues), which pass different `dots`. An outline only responds when
 * its part has a dot. It is hidden from screen readers, so callers must offer
 * the same parts as named buttons.
 */
export default function HousePicture({ viewId, dots, lit, onHover, onPick, showLabel = false, small = false, className = "", style }) {
  const view = HOUSE_VIEWS[viewId];
  const zones = useMemo(() => {
    const ids = new Set(dots.map(d => d.id));
    return zonesFor(viewId).filter(z => ids.has(z.part.id));
  }, [viewId, dots]);
  const hovered = showLabel ? dots.find(d => d.id === lit) : null;
  const pct = ({ x, y }) => ({ left: `${(x / view.w) * 100}%`, top: `${(y / view.h) * 100}%` });

  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden ${className}`}
      style={{ aspectRatio: `${view.w} / ${view.h}`, borderRadius: 14, background: C.brandInk, ...style }}
    >
      <img src={view.src} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      <svg viewBox={`0 0 ${view.w} ${view.h}`} className="absolute inset-0 h-full w-full">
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
              onClick={() => onPick(z.part.id)}
              onMouseEnter={() => onHover(z.part.id)}
              onMouseLeave={() => onHover(null)}
            />
          );
        })}
      </svg>
      {/* The hit area is wider than the dot, for fingers. */}
      {dots.map(d => (
        <span
          key={d.id}
          data-dot={d.id}
          onClick={() => onPick(d.id)}
          onMouseEnter={() => onHover(d.id)}
          onMouseLeave={() => onHover(null)}
          className={`absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center ${small ? "h-6 w-6 md:h-8 md:w-8" : "h-7 w-7 md:h-9 md:w-9"}`}
          style={pct(d)}
        >
          <span
            className={`rounded-full ${small ? "h-3 w-3 md:h-[18px] md:w-[18px]" : "h-3.5 w-3.5 md:h-5 md:w-5"}`}
            style={{
              background: lit === d.id ? C.ok : "#ffffff",
              border: `${small ? 2 : 3}px solid ${lit === d.id ? "#ffffff" : C.brand}`,
              boxShadow: "0 1px 4px rgba(0,0,0,0.45)",
            }}
          />
        </span>
      ))}
      {hovered && (
        <span
          className="pointer-events-none absolute z-10 whitespace-nowrap px-2.5 py-1"
          style={{
            ...pct(hovered),
            // Flip near the edges so the name is never cut off.
            transform: `translate(${hovered.x < view.w * 0.22 ? "-12px" : hovered.x > view.w * 0.78 ? "calc(-100% + 12px)" : "-50%"}, ${hovered.nameBelow || hovered.y < view.h * 0.15 ? "16px" : "calc(-100% - 16px)"})`,
            background: C.ink, color: "#ffffff", borderRadius: 8, fontSize: 13, fontWeight: 700,
          }}
        >
          {hovered.label}
        </span>
      )}
    </div>
  );
}
