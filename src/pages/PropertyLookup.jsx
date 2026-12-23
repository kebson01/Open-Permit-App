import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { searchProperties } from "@/lib/searchProperties";
import { createPageUrl } from "@/utils";
import {
  Search, MapPin, Loader2, AlertTriangle, ArrowRight, CheckCircle2, CircleAlert, Info,
  ChevronDown, Phone, ExternalLink, Link2, Printer, Flag, Ruler, BookOpen, HardHat, Building2,
} from "lucide-react";
import { C, F, T, RADIUS, SHADOW } from "@/lib/theme";
import {
  KIND, classifyPermit, permitTitle, permitDate, sortByDateDesc, rollUp, rollUpText, closeOutSteps, splitRecords,
} from "@/lib/permitStatus";

/**
 * The property report: search an address, get one answer at the top
 * (Action needed / Worth a look / No open permits), the records that need
 * attention with steps to close them, then the full history.
 *
 * Shareable: the open property is kept in the URL as ?folio=…, and a search
 * from the home page arrives as ?q=….
 */

const SUPPORT_EMAIL = "support@open-permit.com";

function fmtDate(raw) {
  if (!raw) return "—";
  const d = new Date(String(raw).length === 10 ? `${raw}T12:00:00` : String(raw).replace(" ", "T"));
  return isNaN(d) ? String(raw).slice(0, 10) : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// The appraiser stores ZIP+4 unpunctuated.
function fmtZip(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 9) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return digits.slice(0, 5);
}

const TONE = {
  action: { fg: C.stop, bg: C.stopSoft, line: "#f2c6c1", icon: CircleAlert },
  review: { fg: C.warn, bg: C.warnSoft, line: "#f1d9a8", icon: Info },
  clear:  { fg: C.ok,   bg: C.okSoft,   line: "#bfe3d1", icon: CheckCircle2 },
  none:   { fg: C.ok,   bg: C.okSoft,   line: "#bfe3d1", icon: CheckCircle2 },
  nodata: { fg: C.muted, bg: C.surface, line: C.line,    icon: Info },
};

const PILL = {
  action: { color: C.stop, background: C.stopSoft },
  review: { color: C.warn, background: C.warnSoft },
  ok:     { color: C.muted, background: "#eef2f6" },
};

function StatusPill({ kind }) {
  const k = KIND[kind];
  const style = kind === "closed" ? { color: C.ok, background: C.okSoft } : PILL[k.level];
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5" style={{ ...style, fontSize: T.caption, fontWeight: 700 }}>
      {k.label}
    </span>
  );
}

function Card({ children, className = "", style }) {
  return (
    <div className={`p-5 ${className}`} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS, ...style }}>
      {children}
    </div>
  );
}

function H2({ children, icon: Icon }) {
  return (
    <h2 className="flex items-center gap-2" style={{ fontFamily: F.head, fontSize: T.lead, fontWeight: 800 }}>
      {Icon && <Icon className="h-4 w-4" style={{ color: C.brand }} aria-hidden="true" />}
      {children}
    </h2>
  );
}

/* ── One record that needs attention ─────────────────────────────── */
function AttentionCard({ permit, city, phone, portalUrl }) {
  const kind = classifyPermit(permit);
  const [open, setOpen] = useState(KIND[kind].level === "action");
  const steps = closeOutSteps(kind, { city, phone, recordId: permit.RECORD_ID });
  const level = KIND[kind].level;

  return (
    <div
      className="overflow-hidden"
      style={{ background: C.surface, border: `1px solid ${level === "action" ? "#f2c6c1" : "#f1d9a8"}`, borderRadius: RADIUS }}
    >
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700, lineHeight: 1.35 }}>{permitTitle(permit)}</p>
          <p className="mt-0.5" style={{ color: C.muted, fontSize: T.small }}>
            {kind === "code" ? "Case" : "Permit"} {permit.RECORD_ID} · {permit.ISSUE_DATE ? "Issued" : "Applied"} {fmtDate(permitDate(permit))}
            {permit.EXPIRATION_DATE ? ` · Expires ${fmtDate(permit.EXPIRATION_DATE)}` : ""}
          </p>
          {permit.DESCRIPTION && (
            <p className="mt-1.5" style={{ color: C.ink, fontSize: T.small, lineHeight: 1.5 }}>{permit.DESCRIPTION}</p>
          )}
        </div>
        <StatusPill kind={kind} />
      </div>

      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left print:hidden"
        style={{ background: "#f7f9fb", borderTop: `1px solid ${C.line}`, color: C.brand, fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}
      >
        <span className="flex-1">{level === "action" ? "How to close it" : "What this means"}</span>
        <ChevronDown className="h-4 w-4 transition-transform" style={{ transform: open ? "rotate(180deg)" : "none" }} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-4 pb-4 pt-3" style={{ background: "#f7f9fb" }}>
          <ol className="list-decimal space-y-1.5 pl-5" style={{ fontSize: T.small, lineHeight: 1.55 }}>
            {steps.map(s => <li key={s}>{s}</li>)}
          </ol>
          {(phone || portalUrl) && (
            <div className="mt-3 flex flex-wrap gap-2 print:hidden">
              {phone && (
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 no-underline"
                  style={{ background: C.brand, color: "#fff", fontSize: T.small, fontWeight: 700 }}
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Call {city} building
                </a>
              )}
              {portalUrl && (
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 no-underline"
                  style={{ border: `1px solid ${C.line}`, background: C.surface, color: C.ink, fontSize: T.small, fontWeight: 700 }}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> {city} permits site
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── "What brings you here?" ─────────────────────────────────────── */
const ROLES = [
  { id: "buyer",      label: "I'm buying this home" },
  { id: "owner",      label: "I own it" },
  { id: "contractor", label: "I'm a contractor" },
  { id: "realtor",    label: "Realtor or title" },
];

function roleTips(role, { level, city }) {
  const hasProblems = level === "action" || level === "review";
  switch (role) {
    case "buyer":
      return [
        hasProblems
          ? "Ask the seller to close the records above before closing, or to explain them in writing."
          : "Nothing is open on file. Keep this report with your closing documents.",
        "Share this report with your agent and home inspector.",
        "Major work with no permit on file (roof, AC, additions, enclosed patios) is worth asking the seller about too.",
      ];
    case "owner":
      return [
        hasProblems
          ? "Start with the \"How to close it\" steps on each record above, and have the permit number ready when you call."
          : "Nothing is open on file. If you're selling, this report helps answer the title company's questions.",
        "Selling or refinancing soon? Closing old permits early avoids delays at the title stage.",
        "If the city's record looks wrong, use \"Something's off\" below.",
      ];
    case "contractor":
      return [
        hasProblems
          ? "An open permit for the same kind of work can hold up a new one. Sort it out, or price it in, before you quote."
          : "Nothing open on file, so a new permit shouldn't be held up by an old one.",
        `See what ${city || "the city"} requires for the permit you need in the Permit Guide.`,
      ];
    case "realtor":
      return [
        "Copy the link to share this report with your client or the seller.",
        hasProblems
          ? "Flag the records above to the seller now. Closing permits can take weeks."
          : "Nothing open on file. Attach the printed report to the listing or closing file.",
      ];
    default:
      return [];
  }
}

function WhyHere({ level, city }) {
  const [role, setRole] = useState(null);
  const tips = role ? roleTips(role, { level, city }) : [];
  return (
    <Card className="print:hidden">
      <H2>What brings you here?</H2>
      <p className="mt-1" style={{ color: C.muted, fontSize: T.small }}>Pick one and we&rsquo;ll point you to the next step.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {ROLES.map(r => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRole(r.id === role ? null : r.id)}
            aria-pressed={role === r.id}
            className="rounded-lg px-3 py-2.5 text-left transition-colors"
            style={{
              minHeight: 44,
              border: `1.5px solid ${role === r.id ? C.brand : C.line}`,
              background: role === r.id ? C.brandSoft : C.surface,
              color: C.ink, fontSize: T.small, fontWeight: 600,
            }}
          >
            {r.label}
          </button>
        ))}
      </div>
      {tips.length > 0 && (
        <ul className="mt-4 space-y-2" style={{ fontSize: T.small, lineHeight: 1.55 }}>
          {tips.map(t => (
            <li key={t} className="flex gap-2">
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0" style={{ color: C.brand }} aria-hidden="true" />
              <span>{t}</span>
            </li>
          ))}
          {role === "contractor" && (
            <li className="flex flex-wrap gap-2 pt-1">
              <Link to={`${createPageUrl("PermitGuide")}?city=${encodeURIComponent(city || "")}`} className="font-semibold" style={{ color: C.brand }}>Open the Permit Guide</Link>
              <span style={{ color: C.faint }}>·</span>
              <Link to="/contractors" className="font-semibold" style={{ color: C.brand }}>Find licensed subs</Link>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

/* ── Share / print / report a problem ───────────────────────────── */
function ReportActions({ folio, address }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/property?folio=${encodeURIComponent(folio)}` : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };
  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Report issue: ${address} (folio ${folio})`)}&body=${encodeURIComponent(`What looks wrong on this report?\n\n${url}\n`)}`;
  const btn = {
    minHeight: 44, border: `1px solid ${C.line}`, background: C.surface, color: C.ink,
    borderRadius: 10, fontSize: T.small, fontWeight: 700,
  };

  return (
    <Card className="print:hidden">
      <H2>Share or save</H2>
      <div className="mt-3 grid gap-2">
        <button type="button" onClick={copy} className="flex items-center gap-2 px-3" style={btn}>
          <Link2 className="h-4 w-4" style={{ color: C.brand }} aria-hidden="true" />
          {copied ? "Link copied" : "Copy link to this report"}
        </button>
        <button type="button" onClick={() => window.print()} className="flex items-center gap-2 px-3" style={btn}>
          <Printer className="h-4 w-4" style={{ color: C.brand }} aria-hidden="true" />
          Print or save as PDF
        </button>
      </div>
      <div className="mt-4 pt-4" style={{ borderTop: `1px solid ${C.line}` }}>
        <p style={{ fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}>Is this the right property?</p>
        <p className="mt-1" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>
          City records sometimes list addresses differently. If a permit here isn&rsquo;t for this property, or one is missing, tell us.
        </p>
        <a href={mail} className="mt-2 inline-flex items-center gap-2 font-semibold no-underline" style={{ color: C.brand, fontSize: T.small }}>
          <Flag className="h-4 w-4" aria-hidden="true" /> Something&rsquo;s off
        </a>
      </div>
    </Card>
  );
}

/* ── Zoning (secondary, collapsed) ──────────────────────────────── */
function Zoning({ zoning }) {
  const [open, setOpen] = useState(false);
  if (!zoning?.zones?.length) return null;
  return (
    <div className="overflow-hidden print:hidden" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="flex w-full items-center gap-2 p-5 text-left">
        <Ruler className="h-4 w-4" style={{ color: C.brand }} aria-hidden="true" />
        <span className="flex-1" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>Residential zoning rules in {zoning.city}</span>
        <ChevronDown className="h-4 w-4 transition-transform" style={{ color: C.faint, transform: open ? "rotate(180deg)" : "none" }} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-5 pb-5">
          <p className="mb-3" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>
            We hold {zoning.city}&rsquo;s zoning districts, but not which one this parcel sits in. The city can confirm it.
          </p>
          <div className="space-y-3">
            {zoning.zones.map(z => (
              <div key={z.id} className="rounded-xl p-3" style={{ background: "#f7f9fb", border: `1px solid ${C.line}` }}>
                <p style={{ fontSize: T.small, fontWeight: 700 }}>{z.zone_code}{z.zone_name ? ` — ${z.zone_name}` : ""}</p>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3" style={{ color: C.muted, fontSize: T.caption }}>
                  {z.front_setback_ft != null && <span>Front setback <strong>{z.front_setback_ft} ft</strong></span>}
                  {z.rear_setback_ft != null && <span>Rear setback <strong>{z.rear_setback_ft} ft</strong></span>}
                  {z.side_setback_ft != null && <span>Side setback <strong>{z.side_setback_ft} ft</strong></span>}
                  {z.max_height_ft != null && <span>Max height <strong>{z.max_height_ft} ft</strong></span>}
                  {z.pool_rear_setback_ft != null && <span>Pool rear <strong>{z.pool_rear_setback_ft} ft</strong></span>}
                  {z.fence_max_height_rear_ft != null && <span>Fence (rear) <strong>{z.fence_max_height_rear_ft} ft</strong></span>}
                  {z.shed_max_size_sqft != null && <span>Shed max <strong>{z.shed_max_size_sqft} sq ft</strong></span>}
                  {z.max_lot_coverage_pct != null && <span>Lot coverage <strong>{z.max_lot_coverage_pct}%</strong></span>}
                </div>
                {z.ordinance_reference && <p className="mt-2" style={{ color: C.faint, fontSize: 11 }}>{z.ordinance_reference}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Page ───────────────────────────────────────────────────────── */
export default function PropertyLookup() {
  const [params, setParams] = useSearchParams();
  const [input, setInput]         = useState(params.get("q") || "");
  const [results, setResults]     = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError]         = useState("");
  const [report, setReport]       = useState(null);
  const [loadingReport, setLoading] = useState(false);
  const [zoning, setZoning]       = useState(null);
  const [showAll, setShowAll]     = useState(false);
  const autoOpen = useRef(false);

  const openProperty = async (p) => {
    setResults([]);
    setLoading(true);
    setReport(null);
    setZoning(null);
    setShowAll(false);
    setError("");
    setParams({ folio: p.folio_number }, { replace: true });
    try {
      const { data, error: rpcError } = await supabase.rpc("get_property_report", { p_folio: p.folio_number });
      if (rpcError) throw rpcError;
      const r = typeof data === "string" ? JSON.parse(data) : data;
      if (!r?.found) { setError("We couldn't find that property. Try searching again."); return; }
      setReport({ ...r, _fallback: p });

      const cityName = r?.city?.name || r?.coverage?.city_name || p.city_name;
      if (cityName) {
        const { data: zones } = await supabase
          .from("zoning_rules").select("*").eq("city_name", cityName).eq("zone_type", "residential").limit(6);
        setZoning({ city: cityName, zones: zones || [] });
      }
    } catch {
      setError("Couldn't load that property. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const runSearch = (e, q = input) => {
    e?.preventDefault();
    setReport(null);
    setParams(q.trim() ? { q: q.trim() } : {}, { replace: true });
    searchProperties(q, setResults, setSearching, setError);
  };

  // Arriving with ?folio= opens the report; with ?q= runs the search, and
  // opens the property straight away when there's exactly one match.
  useEffect(() => {
    const folio = params.get("folio");
    const q = params.get("q");
    if (folio) openProperty({ folio_number: folio });
    else if (q) { autoOpen.current = true; runSearch(null, q); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wait for the search that the ?q= started to finish before deciding.
  const sawSearch = useRef(false);
  useEffect(() => {
    if (!autoOpen.current) return;
    if (searching) { sawSearch.current = true; return; }
    if (!sawSearch.current) return;
    autoOpen.current = false;
    sawSearch.current = false;
    if (results.length === 1) openProperty(results[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, searching]);

  const prop      = report?.property || null;
  const city      = report?.city?.name || report?.coverage?.city_name || report?._fallback?.city_name || "";
  const phone     = report?.city?.building_department_phone || "";
  const portalUrl = report?.city?.portal_url || "";
  const { permits, other, openCodeCase } = useMemo(() => {
    const split = splitRecords(report?.permits || [], report?.folio);
    return { ...split, permits: sortByDateDesc(split.permits), other: sortByDateDesc(split.other) };
  }, [report]);
  const attention = permits.filter(p => KIND[classifyPermit(p)].level !== "ok");
  const summary   = rollUp(permits, !!report?.coverage?.has_permit_records, openCodeCase);
  const headline  = rollUpText(summary, city);
  const tone      = TONE[summary.level];
  const lastUpdated = report?.coverage?.last_updated;
  const visible   = showAll ? permits : permits.slice(0, 12);

  return (
    <div style={{ background: C.ground, fontFamily: F.body, color: C.ink }}>
      {/* Search */}
      <div className="print:hidden" style={{ background: C.surface, borderBottom: `1px solid ${C.line}` }}>
        <div className="mx-auto max-w-[1040px] px-4 py-4">
          {!report && !loadingReport && (
            <>
              <h1 style={{ fontFamily: F.head, fontSize: T.title, fontWeight: 800, letterSpacing: "-0.02em" }}>Look up a property</h1>
              <p className="mb-3 mt-1" style={{ color: C.muted, fontSize: T.small }}>
                Search any Broward County address to see its permit history.
              </p>
            </>
          )}
          <form
            onSubmit={runSearch}
            role="search"
            className="flex items-center gap-2 px-3"
            style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS, boxShadow: SHADOW, maxWidth: 640 }}
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
            <label htmlFor="property-q" className="sr-only">Street address or folio number</label>
            <input
              id="property-q"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={report ? "Search another address" : "Street address or folio number"}
              className="h-12 min-w-0 flex-1 bg-transparent focus:outline-none"
              style={{ fontSize: T.body, color: C.ink }}
            />
            <button
              type="submit"
              disabled={searching}
              className="shrink-0 px-3.5 py-1.5 text-white disabled:opacity-40"
              style={{ background: C.brand, borderRadius: 8, fontFamily: F.head, fontSize: T.small, fontWeight: 700, minHeight: 36 }}
            >
              {searching ? "Searching…" : "Search"}
            </button>
          </form>
        </div>
      </div>

      <div className="mx-auto max-w-[1040px] px-4 pb-24 pt-5 md:pb-12">
        {error && !report && (
          <p className="mb-4 rounded-xl p-3" style={{ background: C.stopSoft, color: C.stop, fontSize: T.small }}>{error}</p>
        )}

        {/* Result picker */}
        {results.length > 0 && (
          <div className="overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS, maxWidth: 640 }}>
            <p className="px-4 pb-2 pt-3 uppercase" style={{ color: C.faint, fontSize: T.caption, fontWeight: 700, letterSpacing: "0.05em" }}>
              {results.length} match{results.length === 1 ? "" : "es"} — pick the property
            </p>
            {results.map(p => (
              <button
                key={p.folio_number}
                onClick={() => openProperty(p)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#f7f9fb]"
                style={{ borderTop: `1px solid ${C.line}` }}
              >
                <MapPin className="h-4 w-4 shrink-0" style={{ color: C.brand }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontSize: T.small, fontWeight: 700 }}>{p.full_address || "—"}</span>
                  <span className="block" style={{ color: C.muted, fontSize: T.caption }}>
                    {p.city_name ? `${p.city_name} · ` : ""}Folio {p.folio_number}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        {loadingReport && (
          <div className="flex items-center justify-center gap-2 p-10" style={{ color: C.muted, fontSize: T.small }}>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading the property report…
          </div>
        )}

        {/* Report */}
        {prop && !loadingReport && (
          <div className="space-y-4">
            {/* Header + status */}
            <Card className="flex flex-wrap items-center gap-5">
              <div className="min-w-0 flex-[1_1_320px]">
                <p className="uppercase" style={{ color: C.faint, fontSize: T.caption, fontWeight: 700, letterSpacing: "0.06em" }}>Property report</p>
                <h1 className="mt-1" style={{ fontFamily: F.head, fontSize: T.display, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
                  {prop.full_address || prop.FOLIO_NUMBER}
                </h1>
                <p className="mt-1" style={{ color: C.muted, fontSize: T.small }}>
                  {[city, prop.SITUS_ZIP_CODE && fmtZip(prop.SITUS_ZIP_CODE), `Folio ${prop.FOLIO_NUMBER}`].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1" style={{ color: C.muted, fontSize: T.caption }}>
                  {prop.NAME_LINE_1 && <span>Owner of record: {prop.NAME_LINE_1}</span>}
                  {prop.BLDG_YEAR_BUILT && prop.BLDG_YEAR_BUILT !== "0" && <span>Built {prop.BLDG_YEAR_BUILT}</span>}
                  {prop.BLDG_TOT_SQ_FOOTAGE && prop.BLDG_TOT_SQ_FOOTAGE !== "0" && <span>{Number(prop.BLDG_TOT_SQ_FOOTAGE).toLocaleString()} sq ft</span>}
                </p>
              </div>

              <div
                className="flex flex-[1_1_280px] items-center gap-3 p-4"
                role="status"
                style={{ background: tone.bg, border: `1px solid ${tone.line}`, borderRadius: RADIUS }}
              >
                <tone.icon className="h-9 w-9 shrink-0" style={{ color: tone.fg }} aria-hidden="true" />
                <div>
                  <p style={{ color: tone.fg, fontFamily: F.head, fontSize: T.title, fontWeight: 800, lineHeight: 1.2 }}>{headline.title}</p>
                  <p style={{ color: C.ink, fontSize: T.small }}>{headline.detail}</p>
                  {lastUpdated && (
                    <p className="mt-1" style={{ color: C.muted, fontSize: T.caption }}>{city} records as of {fmtDate(lastUpdated)}</p>
                  )}
                </div>
              </div>
            </Card>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              {/* Main column */}
              <div className="min-w-0 space-y-4">
                {attention.length > 0 && (
                  <section className="space-y-3">
                    <H2 icon={AlertTriangle}>Needs attention ({attention.length})</H2>
                    {attention.map(p => (
                      <AttentionCard key={p.RECORD_ID || p.id} permit={p} city={city} phone={phone} portalUrl={portalUrl} />
                    ))}
                  </section>
                )}

                {summary.level === "nodata" ? (
                  <Card>
                    <H2 icon={Building2}>Permit history</H2>
                    <p className="mt-2" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.6 }}>
                      We haven&rsquo;t loaded {city || "this city"}&rsquo;s permit records yet. Until we do, the city&rsquo;s building
                      department can tell you what&rsquo;s on file{phone ? ` (${phone})` : ""}.
                    </p>
                    {portalUrl && (
                      <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 font-semibold" style={{ color: C.brand, fontSize: T.small }}>
                        <ExternalLink className="h-4 w-4" aria-hidden="true" /> {city} permits site
                      </a>
                    )}
                  </Card>
                ) : permits.length > 0 && (
                  <Card className="!p-0 overflow-hidden">
                    <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-5">
                      <H2>All permits on file</H2>
                      <span style={{ color: C.faint, fontSize: T.caption }}>{permits.length} record{permits.length === 1 ? "" : "s"}</span>
                    </div>
                    <ul>
                      {visible.map(p => {
                        const kind = classifyPermit(p);
                        return (
                          <li key={p.RECORD_ID || p.id} className="flex items-start gap-3 px-5 py-3" style={{ borderTop: `1px solid ${C.line}` }}>
                            <span className="min-w-0 flex-1">
                              <span className="block" style={{ fontSize: T.small, fontWeight: 600, lineHeight: 1.4 }}>{permitTitle(p)}</span>
                              <span className="block" style={{ color: C.muted, fontSize: T.caption }}>
                                {p.RECORD_ID} · {fmtDate(permitDate(p))}{p.FINAL_DATE ? ` · Final ${fmtDate(p.FINAL_DATE)}` : ""}
                              </span>
                            </span>
                            <StatusPill kind={kind} />
                          </li>
                        );
                      })}
                    </ul>
                    {permits.length > visible.length && (
                      <button
                        type="button"
                        onClick={() => setShowAll(true)}
                        className="w-full px-5 py-3 text-left print:hidden"
                        style={{ borderTop: `1px solid ${C.line}`, color: C.brand, fontSize: T.small, fontWeight: 700 }}
                      >
                        Show all {permits.length} permits
                      </button>
                    )}
                  </Card>
                )}

                {other.length > 0 && (
                  <Card>
                    <details>
                      <summary className="cursor-pointer" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 800 }}>
                        Other city records ({other.length})
                      </summary>
                      <p className="mt-2" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.55 }}>
                        Business licences, estoppel letters and similar paperwork. These aren&rsquo;t permits, so they don&rsquo;t
                        count in the status above.
                      </p>
                      <ul className="mt-2">
                        {other.map(p => (
                          <li key={p.RECORD_ID || p.id} className="py-2" style={{ borderTop: `1px solid ${C.line}`, fontSize: T.small }}>
                            <span className="block" style={{ fontWeight: 600 }}>{permitTitle(p)}</span>
                            <span className="block" style={{ color: C.muted, fontSize: T.caption }}>
                              {p.RECORD_ID} · {fmtDate(permitDate(p))}{p.PERMIT_STATUS ? ` · ${p.PERMIT_STATUS}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </Card>
                )}

                {report?.permits_to_confirm_total > 0 && (
                  <Card>
                    <H2 icon={Info}>Permits at this building with no unit listed</H2>
                    <p className="mt-2" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.55 }}>
                      {city} recorded {report.permits_to_confirm_total} permit{report.permits_to_confirm_total === 1 ? "" : "s"} at{" "}
                      {prop.full_address} without a unit number, so we can&rsquo;t tell which unit {report.permits_to_confirm_total === 1 ? "it belongs" : "they belong"} to.
                      They aren&rsquo;t counted in the status above.
                    </p>
                  </Card>
                )}

                {report?.encumbrances?.length > 0 && (
                  <Card>
                    <H2 icon={AlertTriangle}>Other records on this property</H2>
                    <ul className="mt-2 space-y-2">
                      {report.encumbrances.map(e => (
                        <li key={e.id} style={{ fontSize: T.small }}>
                          <span style={{ fontWeight: 700 }}>{e.title || e.type}</span>
                          {e.status ? <span style={{ color: C.muted }}> · {e.status}</span> : null}
                          {e.description && <span className="block" style={{ color: C.muted }}>{e.description}</span>}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3" style={{ color: C.faint, fontSize: T.caption }}>General information only, not legal advice.</p>
                  </Card>
                )}

                <Zoning zoning={zoning} />
              </div>

              {/* Side column */}
              <aside className="space-y-4">
                <WhyHere level={summary.level} city={city} />
                <ReportActions folio={prop.FOLIO_NUMBER} address={prop.full_address || prop.FOLIO_NUMBER} />
                <Card className="print:hidden">
                  <H2>Planning work here?</H2>
                  <div className="mt-3 grid gap-2">
                    <Link
                      to={`${createPageUrl("PermitGuide")}?city=${encodeURIComponent(city)}`}
                      className="flex items-center gap-2 rounded-lg px-3 py-2.5 no-underline"
                      style={{ background: C.brand, color: "#fff", fontSize: T.small, fontWeight: 700, minHeight: 44 }}
                    >
                      <BookOpen className="h-4 w-4" aria-hidden="true" /> What {city || "the city"} requires
                    </Link>
                    <Link
                      to="/contractors"
                      className="flex items-center gap-2 rounded-lg px-3 py-2.5 no-underline"
                      style={{ border: `1px solid ${C.line}`, color: C.ink, fontSize: T.small, fontWeight: 700, minHeight: 44 }}
                    >
                      <HardHat className="h-4 w-4" style={{ color: C.brand }} aria-hidden="true" /> Find a licensed contractor
                    </Link>
                  </div>
                </Card>
              </aside>
            </div>

            <p className="pt-2" style={{ color: C.faint, fontSize: T.caption, lineHeight: 1.6 }}>
              Property data comes from the Broward County Property Appraiser and permit data from {city || "city"} records. It can lag
              behind the city&rsquo;s own system. Confirm anything you intend to rely on with {city || "the city"} directly. General
              guidance only, not legal advice.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
