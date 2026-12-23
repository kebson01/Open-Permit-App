import { describePermit } from "@/lib/houseSpots";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, X, BookOpen, ChevronRight, Phone, ExternalLink, Info } from "lucide-react";
import { useCities, cityUsesBrowardCounty } from "@/hooks/useCities";
import { fetchPermitTypes, resolveCity, rememberCity } from "@/lib/permitTypes";
import { PERMIT_GROUPS, groupFor, searchPermits } from "@/lib/permitGroups";
import { partForZone } from "@/lib/houseParts";
import DetailedHouse from "@/components/house/DetailedHouse";
import OrdinancesPanel from "@/components/map/OrdinancesPanel";
import AIDrawer from "@/components/ai/AIDrawer";
import CityBar from "@/components/CityBar";
import { C, F, T, RADIUS } from "@/lib/theme";

function CityNotCovered({ city, cityRow }) {
  const county = cityUsesBrowardCounty(cityRow);
  const phone  = cityRow?.building_department_phone;
  const portal = cityRow?.portal_url;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#eaf1f8] flex items-center justify-center shrink-0">
          <Info className="w-5 h-5 text-[#003466]" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold text-gray-900">
            {county
              ? `Broward County handles permits for ${city}`
              : `We haven't loaded ${city}'s permits yet`}
          </h2>
          <p className="text-sm text-gray-500 mt-1.5 leading-relaxed">
            {county
              ? `${city} has no separate building department. Applications, fees and inspections all go through the Broward County Building Division.`
              : `${city} runs its own building department, but we don't have its permit types on file. Contact them directly — or switch to a city we cover.`}
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            {portal && (
              <a href={portal} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white no-underline hover:opacity-90 transition-opacity"
                style={{ background: "#003466" }}>
                <ExternalLink className="w-4 h-4" />
                {county ? "Broward County Building" : `${city} Building Department`}
              </a>
            )}
            {phone && (
              <a href={`tel:${phone.replace(/[^0-9]/g, "")}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 no-underline hover:bg-gray-50 transition-colors">
                <Phone className="w-4 h-4" /> {phone}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const permitUrl = (permit, city) =>
  `/PermitInfo?permit=${encodeURIComponent(permit.name)}&city=${encodeURIComponent(city)}`;

function PermitRow({ permit, city, first }) {
  return (
    <li style={{ borderTop: first ? "none" : `1px solid ${C.line}` }}>
      <Link
        to={permitUrl(permit, city)}
        className="flex items-center gap-3 px-4 py-3 no-underline transition-colors hover:bg-[#f7f9fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">
          <span className="block" style={{ color: C.ink, fontFamily: F.head, fontSize: T.body, fontWeight: 700, lineHeight: 1.35 }}>
            {permit.name}
          </span>
          {describePermit(permit) && (
            <span className="mt-0.5 block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.45 }}>{describePermit(permit)}</span>
          )}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
      </Link>
    </li>
  );
}

/**
 * Every permit a city issues: on a detailed house, and as a searchable list.
 *
 * Home's house covers the dozen most common jobs. This one has a spot for
 * nearly every permit, and the list below has the rest (paperwork, signs,
 * commercial work). City, view, spot, search and filter all live in the
 * address, so coming back from a permit returns to the same place.
 */
export default function PermitGuide() {
  const [params, setParams] = useSearchParams();
  const city = resolveCity(params.get("city"));
  // Old links name a zone of the house picture instead of a search.
  const zone = params.get("zone") || "";
  const group = params.get("group") || "all";
  const zonePart = partForZone(zone)?.id || "";
  const spot = params.get("part") ?? zonePart;
  const view = params.get("view") === "back" ? "back" : "front";
  const query = params.get("q") ?? (zonePart ? "" : zone);

  const { cities } = useCities();
  const [codesOpen, setCodesOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [aiOpen, setAiOpen] = useState(false);

  const { data: permits = [], isLoading } = useQuery({
    queryKey: ["permit-types", city],
    queryFn: () => fetchPermitTypes(city),
    staleTime: 5 * 60 * 1000,
  });

  const go = (next) => {
    const all = { city, q: query, group, part: spot, view, ...next };
    if (all.group === "all") all.group = "";
    if (all.view === "front") all.view = "";
    setParams(Object.fromEntries(Object.entries(all).filter(([, v]) => v)), { replace: true, preventScrollReset: true });
  };

  const found = searchPermits(permits, query);
  const groups = PERMIT_GROUPS
    .map(g => ({ ...g, items: found.filter(p => groupFor(p) === g.id) }))
    .filter(g => g.items.length > 0);
  // A chosen group can be empty after a new search or city; show everything then.
  const active = groups.some(g => g.id === group) ? group : "all";
  const shown = active === "all" ? groups : groups.filter(g => g.id === active);

  return (
    <div style={{ background: C.ground, fontFamily: F.body, color: C.ink, minHeight: "100vh" }} className="pb-24">
      <CityBar value={city} onChange={(name) => { rememberCity(name); go({ city: name }); }} />

      <div className="mx-auto max-w-[1160px] px-4 pt-6">
        <h1 style={{ fontFamily: F.head, fontSize: T.display, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
          All permits in {city}
        </h1>
        <p className="mt-1.5" style={{ color: C.muted, fontSize: T.body, lineHeight: 1.5 }}>
          Tap your project on the house, or search the list below it.
        </p>

        {isLoading ? (
          <p role="status" className="py-12 text-center" style={{ color: C.muted, fontSize: T.body }}>Getting {city}&rsquo;s permits…</p>
        ) : permits.length === 0 ? (
          <div className="mt-5"><CityNotCovered city={city} cityRow={cities.find(c => c.name === city)} /></div>
        ) : (
          <>
            <div className="mt-4">
              <DetailedHouse
                permits={permits}
                permitUrl={(p) => permitUrl(p, city)}
                viewId={view}
                spotId={spot}
                onView={(id) => go({ view: id, part: "" })}
                onSpot={(id) => go({ part: id })}
              />
            </div>

            <h2 className="mt-8" style={{ fontFamily: F.head, fontSize: T.title, fontWeight: 800, letterSpacing: "-0.01em" }}>
              Full list
            </h2>
            <div
              className="mt-3 flex items-center gap-2 pl-3.5 pr-1.5 focus-within:ring-2"
              style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}
            >
              <Search className="h-5 w-5 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
              <label htmlFor="permit-search" className="sr-only">Search permits</label>
              <input
                id="permit-search"
                type="text"
                value={query}
                onChange={(e) => go({ q: e.target.value })}
                placeholder="Search, like water heater or shed"
                autoComplete="off"
                className="h-12 min-w-0 flex-1 bg-transparent focus:outline-none"
                style={{ fontFamily: F.body, fontSize: T.lead, color: C.ink }}
              />
              {query && (
                <button type="button" onClick={() => go({ q: "" })} aria-label="Clear search" className="flex h-10 w-10 items-center justify-center" style={{ color: C.muted }}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {groups.length > 1 && (
              <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" role="group" aria-label="Kind of project">
                {[{ id: "all", label: "All", items: found }, ...groups].map(g => {
                  const on = active === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => go({ group: g.id })}
                      aria-pressed={on}
                      className="min-h-[40px] shrink-0 whitespace-nowrap px-3.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2"
                      style={{
                        background: on ? C.brand : C.surface, color: on ? "#ffffff" : C.ink,
                        border: `1px solid ${on ? C.brand : C.line}`, borderRadius: 999,
                        fontFamily: F.head, fontSize: T.small, fontWeight: 700,
                      }}
                    >
                      {g.label} <span style={{ opacity: 0.7, fontWeight: 600 }}>{g.items.length}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <p role="status" className="sr-only">{found.length} permits found</p>

            {found.length === 0 && (
              <div className="mt-5 px-4 py-8 text-center" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}>
                <p style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>
                  Nothing in {city}&rsquo;s list matches &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>
                  That doesn&rsquo;t mean you don&rsquo;t need a permit. Try another word, or ask the city.
                </p>
              </div>
            )}

            <div className="mt-6 gap-5 lg:columns-2">
              {shown.map(g => (
                <section key={g.id} className="mb-6 break-inside-avoid">
                  <h3 className="mb-2" style={{ fontFamily: F.head, fontSize: T.lead, fontWeight: 800, letterSpacing: "-0.01em" }}>{g.label}</h3>
                  <ul className="overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}>
                    {g.items.map((p, i) => <PermitRow key={p.id || p.name} permit={p} city={city} first={i === 0} />)}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setCodesOpen(true)}
          className="mt-6 flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f7f9fb] focus-visible:outline-none focus-visible:ring-2"
          style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}
        >
          <BookOpen className="h-5 w-5 shrink-0" style={{ color: C.brand }} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>{city}&rsquo;s local rules</span>
            <span className="block" style={{ color: C.muted, fontSize: T.small }}>Setbacks, heights and other city codes</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
        </button>
      </div>

      <OrdinancesPanel
        open={codesOpen}
        onClose={() => setCodesOpen(false)}
        city={city}
        onAskAI={(msg) => { setQuestion(msg); setAiOpen(true); }}
      />
      <AIDrawer open={aiOpen} onClose={() => setAiOpen(false)} currentPageName="PermitGuide" initialMessage={question} />
    </div>
  );
}
