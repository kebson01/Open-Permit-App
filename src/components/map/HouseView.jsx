import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ZoomIn, ZoomOut, Maximize2, X } from "lucide-react";
import { FRONT_ZONES, BACK_ZONES } from "@/lib/houseZones";

const IMAGES = {
  front:               "/property/FrontView.png",
  back:                "/property/BackView.png",
  eagle:               "/property/EagleEyeView2.png",
  commercial:          "/property/commercialProperty.png",
  commercial_building: "/property/commercialProperty.png",
};

const IMAGE_DIMS = {
  front:               { w: 1375, h: 750 },
  back:                { w: 1380, h: 768 },
  eagle:               { w: 1377, h: 750 },
  commercial:          { w: 1400, h: 760 },
  commercial_building: { w: 1400, h: 760 },
};

const EAGLE_ZONES = [
  { id: "bedroom1",   label: "Residential Remodel",  desc: "Bedroom renovation",                       points: "346,159 449,159 449,260 346,260",        color: "rgba(245,158,11,0.20)",  stroke: "#f59e0b" },
  { id: "bath1",      label: "Plumbing",             desc: "Bathroom plumbing / fixture installation",  points: "449,158 492,158 492,247 449,247",        color: "rgba(6,182,212,0.32)",   stroke: "#06b6d4" },
  { id: "bath2",      label: "Plumbing",             desc: "Bathroom plumbing / fixture installation",  points: "336,266 391,266 391,336 336,336",        color: "rgba(6,182,212,0.32)",   stroke: "#06b6d4" },
  { id: "closet",     label: "Residential Remodel",  desc: "Closet / interior renovation",              points: "393,288 449,288 449,338 393,338",        color: "rgba(245,158,11,0.18)",  stroke: "#f59e0b" },
  { id: "garage",     label: "Residential Remodel",  desc: "Garage conversion / remodel",               points: "333,345 492,345 492,503 333,503",        color: "rgba(245,158,11,0.20)",  stroke: "#f59e0b" },
  { id: "familyroom", label: "Residential Remodel",  desc: "Great room / living area renovation",       points: "500,228 661,228 661,390 500,390",       color: "rgba(245,158,11,0.22)",  stroke: "#f59e0b" },
  { id: "dining",     label: "Residential Remodel",  desc: "Dining area renovation",                   points: "500,390 630,390 630,518 500,518",       color: "rgba(245,158,11,0.20)",  stroke: "#f59e0b" },
  { id: "kitchen",    label: "Residential Remodel",  desc: "Kitchen remodel / interior renovation",     points: "663,230 775,230 775,392 663,392",       color: "rgba(245,158,11,0.28)",  stroke: "#f59e0b" },
  { id: "laundry",    label: "Plumbing",             desc: "Laundry room plumbing",                     points: "816,161 876,161 876,240 816,240",        color: "rgba(6,182,212,0.32)",   stroke: "#06b6d4" },
  { id: "bedroom2",   label: "Residential Remodel",  desc: "Bedroom renovation",                       points: "780,238 871,238 871,353 780,353",       color: "rgba(245,158,11,0.20)",  stroke: "#f59e0b" },
  { id: "bath3",      label: "Plumbing",             desc: "Bathroom plumbing / fixture installation",  points: "763,412 873,412 873,518 763,518",        color: "rgba(6,182,212,0.32)",   stroke: "#06b6d4" },
  { id: "bath4",      label: "Plumbing",             desc: "Bathroom plumbing / fixture installation",  points: "806,358 872,358 872,410 806,410",        color: "rgba(6,182,212,0.32)",   stroke: "#06b6d4" },
  { id: "pool_e",     label: "Pool & Spa",           desc: "New swimming pool / spa installation",      points: "896,137 895,256 1038,256 1038,288 1094,287 1094,136", color: "rgba(6,182,212,0.32)", stroke: "#06b6d4" },
  { id: "patio1",     label: "Patio / Slab",         desc: "Paver patio or concrete slab",              points: "862,79 881,271 903,275 903,336 1038,332 1034,261 898,257 893,138 1092,140 1139,77", color: "rgba(245,158,11,0.18)", stroke: "#f59e0b" },
  { id: "patio2",     label: "Patio / Slab",          desc: "Paver patio or concrete slab",             points: "1139,77 1139,327 1039,328 1038,288 1094,285 1094,141", color: "rgba(245,158,11,0.18)", stroke: "#f59e0b" },
  { id: "roof_e",     label: "Roof / Re-Roof",        desc: "Roofing replacement or repair",            points: "881,266 904,270 904,523 878,521",       color: "rgba(239,68,68,0.18)",   stroke: "#ef4444" },
  { id: "balcony1",   label: "Residential Addition",  desc: "Balcony / deck addition",                 points: "502,156 500,227 659,230 658,162",       color: "rgba(99,102,241,0.28)",  stroke: "#6366f1" },
  { id: "balcony2",   label: "Residential Addition",  desc: "Balcony / deck addition",                  points: "661,106 865,106 865,157 661,157",       color: "rgba(99,102,241,0.28)",  stroke: "#6366f1" },
  { id: "balcony3",   label: "Residential Addition",  desc: "Balcony / deck addition",                  points: "641,474 760,474 760,514 641,514",       color: "rgba(99,102,241,0.28)",  stroke: "#6366f1" },
  { id: "ac_e",       label: "A/C Replacement",       desc: "Air conditioning change-out (≤5 tons)",     points: "904,424 939,424 939,498 904,498",       color: "rgba(14,165,233,0.4)",   stroke: "#0ea5e9" },
  { id: "driveway_e", label: "Driveway (Paver)",      desc: "Paver driveway installation",              points: "368,505 505,505 505,731 368,731",       color: "rgba(107,114,128,0.28)", stroke: "#6b7280" },
  { id: "walkway_e",  label: "Walkway / Sidewalk",     desc: "Concrete paths and sidewalk",              points: "671,534 667,564 508,561 504,596 670,592 671,730 721,730 722,535", color: "rgba(156,163,175,0.35)", stroke: "#9ca3af" },
  { id: "sidewalk_e", label: "Walkway / Sidewalk",     desc: "Public sidewalk / curb installation",      points: "3,675 1373,679 1377,707 -1,706",        color: "rgba(156,163,175,0.28)", stroke: "#9ca3af" },
  { id: "fence_e",    label: "Fence / Gate",           desc: "Fence and gate installation",              points: "171,672 179,21 1200,21 1209,679 1189,672 1179,46 204,39 199,668", color: "rgba(34,197,94,0.25)", stroke: "#22c55e" },
];

const COMMERCIAL_ZONES = [
  { id: "ev-chargers",       label: "EV Charging Station",        desc: "Electric vehicle charging station installation",  points: "1114,448 876,621 927,655 1114,485",                                                                          color: "rgba(34,197,94,0.45)",   stroke: "#22c55e" },
  { id: "light-pole",        label: "Light Pole / Utility",       desc: "Light pole installation permit",                  points: "1018,310 1045,311 1029,591 1011,591",                                                                        color: "rgba(234,179,8,0.5)",    stroke: "#eab308" },
  { id: "underground-drain", label: "Underground Drainage",       desc: "Underground drainage / stormwater system",        points: "605,580 498,626 661,766 902,767 911,748 722,641",                                                            color: "rgba(6,182,212,0.45)",   stroke: "#06b6d4" },
  { id: "asphalt",           label: "Asphalt / Milling & Paving", desc: "Asphalt repair, milling & paving",               points: "334,408 738,280 829,321 428,459",                                                                            color: "rgba(236,72,153,0.5)",   stroke: "#ec4899" },
  { id: "seal-coat",         label: "Seal Coat & Striping",       desc: "Seal coat and parking lot striping",              points: "415,477 814,325 977,377 661,546 629,534 565,560",                                                            color: "rgba(14,165,233,0.45)",  stroke: "#0ea5e9" },
  { id: "sidewalk-rep",      label: "Sidewalk / Curb",            desc: "Sidewalk repair / curb replacement",              points: "266,427 530,611 569,589 304,410",                                                                            color: "rgba(163,230,53,0.55)",  stroke: "#84cc16" },
  { id: "pavement",          label: "Pavement / Earthwork",       desc: "Pavement construction or earthwork permit",       points: "1210,233 1072,398 1180,439 1088,540 1055,574 1013,767 1276,763 1406,433 1404,335 1322,245",                  color: "rgba(249,115,22,0.4)",   stroke: "#f97316" },
  { id: "utility-boring",    label: "Utility Boring",             desc: "Underground utility boring permit",               points: "120,510 119,584 503,691 503,597 295,525 169,485",                                                            color: "rgba(139,92,246,0.45)",  stroke: "#8b5cf6" },
  { id: "signs",             label: "Sign Permit",                desc: "Commercial signage installation",                 points: "955,614 952,665 1017,693 1022,630",                                                                          color: "rgba(239,68,68,0.55)",   stroke: "#ef4444" },
];

const LEGENDS = {
  front: [
    { label: "Roof / Re-Roof", color: "#ef4444" }, { label: "Solar Panels", color: "#eab308" },
    { label: "Window Replacement", color: "#3b82f6" }, { label: "Door Replacement", color: "#8b5cf6" },
    { label: "Garage Door", color: "#f97316" }, { label: "A/C Replacement", color: "#0ea5e9" },
    { label: "Electrical Service", color: "#eab308" }, { label: "Pool & Spa", color: "#06b6d4" },
    { label: "Pool Equipment", color: "#f97316" }, { label: "Driveway / Walkway", color: "#6b7280" },
  ],
  back: [
    { label: "Roof / Re-Roof", color: "#ef4444" }, { label: "Window Replacement", color: "#3b82f6" },
    { label: "Door Replacement", color: "#8b5cf6" }, { label: "A/C Replacement", color: "#0ea5e9" },
    { label: "Pool & Spa", color: "#06b6d4" }, { label: "Pool Equipment", color: "#f97316" },
    { label: "Patio / Slab", color: "#f59e0b" }, { label: "Covered Patio", color: "#6b7280" },
    { label: "Pergola", color: "#d97706" }, { label: "Fence / Gate", color: "#22c55e" },
  ],
  eagle: [
    { label: "Roof / Re-Roof", color: "#ef4444" }, { label: "Residential Remodel", color: "#f59e0b" },
    { label: "Plumbing", color: "#06b6d4" }, { label: "A/C Replacement", color: "#0ea5e9" },
    { label: "Residential Addition", color: "#6366f1" }, { label: "Pool & Spa", color: "#06b6d4" },
    { label: "Patio / Slab", color: "#f59e0b" }, { label: "Driveway (Paver)", color: "#6b7280" },
    { label: "Walkway / Sidewalk", color: "#9ca3af" }, { label: "Fence / Gate", color: "#22c55e" },
  ],
  commercial: [
    { label: "EV Charging Station", color: "#22c55e" }, { label: "Light Pole / Utility", color: "#eab308" },
    { label: "Underground Drainage", color: "#06b6d4" }, { label: "Asphalt / Milling & Paving", color: "#ec4899" },
    { label: "Seal Coat & Striping", color: "#0ea5e9" }, { label: "Sidewalk / Curb", color: "#84cc16" },
    { label: "Pavement / Earthwork", color: "#f97316" }, { label: "Utility Boring", color: "#8b5cf6" },
    { label: "Sign Permit", color: "#ef4444" },
  ],
};

const VIEW_ZONES = { front: FRONT_ZONES, back: BACK_ZONES, eagle: EAGLE_ZONES, commercial: COMMERCIAL_ZONES, commercial_building: COMMERCIAL_ZONES };

// Inner map component — always fills its parent via absolute inset-0
function MapCanvas({ view, showHighlights, onZoneClick }) {
  const containerRef = useRef(null);
  const [imgRect, setImgRect] = useState(null);
  const [hoveredZone, setHoveredZone] = useState(null);
  const [tappedZone, setTappedZone] = useState(null);

  const dims = IMAGE_DIMS[view] || IMAGE_DIMS.front;
  const zones = VIEW_ZONES[view] || FRONT_ZONES;
  const imgSrc = IMAGES[view] || IMAGES.front;

  const computeRect = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (!cw || !ch) return;
    const imgAspect = dims.w / dims.h;
    const conAspect = cw / ch;
    let rw, rh, rx, ry;
    if (imgAspect > conAspect) {
      rw = cw; rh = cw / imgAspect; rx = 0; ry = (ch - rh) / 2;
    } else {
      rh = ch; rw = ch * imgAspect; rx = (cw - rw) / 2; ry = 0;
    }
    setImgRect({ x: rx, y: ry, w: rw, h: rh });
  }, [dims]);

  useEffect(() => {
    setImgRect(null);
    setTappedZone(null);
    const t1 = setTimeout(computeRect, 50);
    const t2 = setTimeout(computeRect, 300);
    const ro = new ResizeObserver(computeRect);
    if (containerRef.current) ro.observe(containerRef.current);
    const onOrient = () => { setTimeout(computeRect, 150); setTimeout(computeRect, 500); };
    window.addEventListener("resize", computeRect);
    window.addEventListener("orientationchange", onOrient);
    return () => {
      clearTimeout(t1); clearTimeout(t2);
      ro.disconnect();
      window.removeEventListener("resize", computeRect);
      window.removeEventListener("orientationchange", onOrient);
    };
  }, [view, computeRect]);

  const scalePoints = (pointsStr) => {
    if (!imgRect) return "";
    return pointsStr.trim().split(/\s+/).map(pair => {
      const [px, py] = pair.split(",").map(Number);
      return `${imgRect.x + (px / dims.w) * imgRect.w},${imgRect.y + (py / dims.h) * imgRect.h}`;
    }).join(" ");
  };

  const getBBoxCenter = (scaledPoints) => {
    const pairs = scaledPoints.trim().split(/\s+/).map(p => p.split(",").map(Number));
    const xs = pairs.map(p => p[0]);
    const ys = pairs.map(p => p[1]);
    return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: Math.min(...ys) };
  };

  const handleZoneTap = (e, zone) => {
    e.preventDefault();
    e.stopPropagation();
    setTappedZone(prev => prev === zone.id ? null : zone.id);
    onZoneClick(zone.label, zone.desc);
  };

  return (
    <div ref={containerRef} style={{ position: "absolute", inset: 0 }} className="bg-gray-900 overflow-hidden select-none touch-none">
      <AnimatePresence mode="wait">
        <motion.img
          key={view}
          src={imgSrc}
          alt={`House ${view} view`}
          className="absolute inset-0 w-full h-full"
          style={{ objectFit: "contain", objectPosition: "center" }}
          draggable={false}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onLoad={computeRect}
        />
      </AnimatePresence>

      {imgRect && (
        <svg className="absolute inset-0 w-full h-full" style={{ zIndex: 2 }}>
          {zones.map((zone) => {
            const isHovered = hoveredZone === zone.id;
            const isTapped = tappedZone === zone.id;
            const isActive = isHovered || isTapped;
            const visible = showHighlights || isActive;
            const scaled = scalePoints(zone.points);
            const { cx, cy } = getBBoxCenter(scaled);
            return (
              <g key={zone.id} style={{ cursor: "pointer" }}
                onClick={() => { setTappedZone(p => p === zone.id ? null : zone.id); onZoneClick(zone.label, zone.desc); }}
                onTouchEnd={(e) => handleZoneTap(e, zone)}
                onMouseEnter={() => setHoveredZone(zone.id)}
                onMouseLeave={() => setHoveredZone(null)}
              >
                <polygon points={scaled} fill="transparent" stroke="transparent" strokeWidth={20} style={{ pointerEvents: "all" }} />
                <polygon points={scaled}
                  fill={visible ? zone.color : "transparent"}
                  stroke={visible ? zone.stroke : "transparent"}
                  strokeWidth={isActive ? 2.5 : 1.5}
                  strokeDasharray={isActive ? "0" : "5,4"}
                  style={{ transition: "fill 0.15s, stroke 0.15s", pointerEvents: "none" }}
                />
                {isActive && (
                  <g style={{ pointerEvents: "none" }}>
                    <rect x={cx - 75} y={cy - 36} width={150} height={28} rx={6} ry={6} fill="rgba(0,0,0,0.88)" />
                    <text x={cx} y={cy - 17} textAnchor="middle" fill="white" fontSize={12} fontWeight="600" style={{ userSelect: "none" }}>
                      {zone.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}

      <div className="absolute bottom-2 right-3 text-white/60 text-xs pointer-events-none" style={{ zIndex: 3 }}>
        {showHighlights ? "Tap any highlighted zone" : "Tap to discover permit zones"}
      </div>
    </div>
  );
}

export default function HouseView({ view, showHighlights, onZoneClick }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const lastTouchDist = useRef(null);
  const isPanning = useRef(false);
  const panStart = useRef(null);

  const legend = LEGENDS[view] || LEGENDS[view === "commercial_building" ? "commercial" : "front"];

  useEffect(() => {
    setScale(1); setOffset({ x: 0, y: 0 });
  }, [view]);

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isFullscreen]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === "Escape") setIsFullscreen(false); };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      lastTouchDist.current = Math.sqrt(dx * dx + dy * dy);
      isPanning.current = false;
    } else if (e.touches.length === 1 && scale > 1) {
      isPanning.current = true;
      panStart.current = { x: e.touches[0].clientX - offset.x, y: e.touches[0].clientY - offset.y };
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && lastTouchDist.current !== null) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDist = Math.sqrt(dx * dx + dy * dy);
      setScale(s => Math.min(Math.max(s * (newDist / lastTouchDist.current), 1), 4));
      lastTouchDist.current = newDist;
    } else if (e.touches.length === 1 && isPanning.current && panStart.current) {
      e.preventDefault();
      setOffset({ x: e.touches[0].clientX - panStart.current.x, y: e.touches[0].clientY - panStart.current.y });
    }
  };

  const handleTouchEnd = () => {
    lastTouchDist.current = null;
    isPanning.current = false;
    if (scale <= 1) setOffset({ x: 0, y: 0 });
  };

  const zoomTransformStyle = {
    transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px)`,
    transformOrigin: "center center",
    transition: isPanning.current ? "none" : "transform 0.1s ease-out",
  };

  return (
    <div className="space-y-4">
      {/* Normal view */}
      {!isFullscreen && (
        <div
          className="rounded-2xl shadow-xl border border-gray-200 w-full"
          style={{ position: "relative", aspectRatio: "16/9", overflow: "hidden", backgroundColor: "#111827" }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div style={{ position: "absolute", inset: 0 }}>
            <div style={{ ...zoomTransformStyle, width: "100%", height: "100%" }}>
              <MapCanvas view={view} showHighlights={showHighlights} onZoneClick={onZoneClick} />
            </div>
          </div>
          {/* Zoom controls overlaid inside the map */}
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
            <button onClick={() => setScale(s => Math.min(s + 0.5, 4))} className="w-8 h-8 rounded-lg bg-black/50 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button onClick={() => { setScale(s => { const n = Math.max(s - 0.5, 1); if (n <= 1) setOffset({ x: 0, y: 0 }); return n; }); }} className="w-8 h-8 rounded-lg bg-black/50 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
              <ZoomOut className="w-4 h-4" />
            </button>
            {scale > 1 && (
              <>
                <button onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }} className="w-8 h-8 rounded-lg bg-black/50 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
                  <X className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium text-white bg-black/50 backdrop-blur-sm px-2 py-1 rounded-lg border border-white/10">{Math.round(scale * 100)}%</span>
              </>
            )}
          </div>
          <button
            onClick={() => setIsFullscreen(true)}
            className="absolute top-3 right-3 z-10 w-9 h-9 rounded-xl bg-black/50 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur-sm"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Fullscreen */}
      {isFullscreen && (
        <div
          className="fixed z-50 bg-black"
          style={{ top: 0, left: 0, width: "100vw", height: "100dvh" }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            <div style={{ ...zoomTransformStyle, position: "relative", width: "100%", height: "100%" }}>
              <MapCanvas view={view} showHighlights={showHighlights} onZoneClick={onZoneClick} />
            </div>
          </div>
          <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
            <button onClick={() => setScale(s => Math.min(s + 0.5, 4))} className="w-9 h-9 rounded-xl bg-black/60 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button onClick={() => { setScale(s => { const n = Math.max(s - 0.5, 1); if (n <= 1) setOffset({ x: 0, y: 0 }); return n; }); }} className="w-9 h-9 rounded-xl bg-black/60 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
              <ZoomOut className="w-4 h-4" />
            </button>
            {scale > 1 && <span className="text-xs font-medium text-blue-400 bg-black/60 backdrop-blur-sm px-2 py-1 rounded-lg border border-white/10">{Math.round(scale * 100)}%</span>}
          </div>
          <button onClick={() => setIsFullscreen(false)} className="absolute top-3 right-3 z-10 w-9 h-9 rounded-xl bg-black/60 backdrop-blur-sm text-white flex items-center justify-center border border-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Legend */}
      {showHighlights && !isFullscreen && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Permit Zones Legend — click any zone to learn more</p>
          <div className="flex flex-wrap gap-x-3 gap-y-2">
            {legend.map(item => (
              <button
                key={item.label}
                onClick={() => onZoneClick(item.label, "")}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: item.color, opacity: 0.85 }} />
                <span className="text-xs text-gray-600 hover:text-gray-900">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}