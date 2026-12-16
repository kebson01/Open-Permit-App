import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search, BookOpen, HardHat, ChevronRight, ChevronDown,
  ShieldAlert, ListChecks, Wrench, Home as HomeIcon, KeyRound, Hammer, FileText,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useCities } from "@/hooks/useCities";
import { C, F, T, RADIUS, SHADOW } from "@/lib/theme";

/**
 * The start screen.
 *
 * Open Permit is now a property permit lookup first: someone arrives with an
 * address and one question — is anything open on this house? So the page
 * leads with the address search, says plainly what the report shows, and
 * keeps the permit guide and contractor search as supporting tools below.
 * Questions go to the small "Ask a question" button in the corner.
 */

// Each of these previously cited a bill number and effective date. Verified
// against flsenate.gov and leg.state.fl.us:
//   - "HB 837 - Permit Exemptions (eff. July 1 2024)" - HB 837 (2023) is the
//     Civil Remedies act, effective March 24 2023. Not a permit statute.
//   - "Private Providers (HB 635)" - the mechanism is real and lives at
//     FS 553.791, but that bill number and the "10-15 business days" figure
//     could not be confirmed.
//   - "Permit Expiration - 180 Days" - contradicted by cities we cover;
//     Sunrise requires an approved inspection every 90 days.
// What remains is limited to what a primary source supports.
const LAW_CARDS = [
  {
    title: "You can be your own contractor",
    body: "Owners of a single-family home may act as their own contractor on a residence they will occupy. You must appear in person, sign a disclosure statement, and personally supervise the work on site — and selling within a year of completion voids the exemption.",
    source: "Fla. Stat. 489.103(7)",
  },
  {
    title: "A Notice of Commencement comes first",
    body: "Florida requires an NOC before the first inspection when the contract is over $5,000 — except HVAC repair or replacement under $15,000. Some cities require one sooner.",
    source: "Fla. Stat. 713.135",
  },
  {
    title: "You can hire a private provider",
    body: "Florida lets you hire a licensed private provider to do plans review and inspections instead of waiting on the city, and the city must reduce its fees when you do.",
    source: "Fla. Stat. 553.791",
  },
  {
    title: "Permits expire",
    body: "A permit lapses if work stalls — but the window differs by city, and some run inspection-to-inspection rather than from the issue date. Check yours before assuming you still have time.",
    source: "Varies by city",
  },
];

const WHAT_YOU_SEE = [
  { icon: ShieldAlert, title: "One clear answer", body: "Action needed, worth a look, or no open permits." },
  { icon: ListChecks,  title: "Every permit on file", body: "What the work was, when, and where it stands." },
  { icon: Wrench,      title: "How to close it", body: "Plain steps and who to call at the city." },
];

const WHO = [
  { icon: KeyRound,  title: "Buying a home",     body: "Catch open or expired permits before closing." },
  { icon: HomeIcon,  title: "Own a home",        body: "Close out old permits before you sell or refinance." },
  { icon: Hammer,    title: "Contractors",       body: "Check a job site's history before you quote." },
  { icon: FileText,  title: "Realtors and title", body: "Screen a listing or closing file in a minute." },
];

const TOOLS = [
  { icon: BookOpen, to: "/PermitGuide", title: "Permit Guide",              sub: "What a city requires for the work you're planning" },
  { icon: HardHat,  to: "/contractors", title: "Find a licensed contractor", sub: "Search the state licence file by trade and city" },
];

function Section({ title, children, className = "" }) {
  return (
    <section className={className}>
      <h2 className="mb-2" style={{ fontFamily: F.head, fontSize: T.lead, fontWeight: 800, letterSpacing: "-0.01em" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Card({ children, className = "" }) {
  return (
    <div
      className={`overflow-hidden ${className}`}
      style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS }}
    >
      {children}
    </div>
  );
}

function LawCard({ card, open, onToggle }) {
  return (
    <div style={{ borderBottom: `1px solid ${C.line}` }}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1" style={{ color: C.ink, fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}>
          {card.title}
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 transition-transform"
          style={{ color: C.faint, transform: open ? "rotate(180deg)" : "none" }}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="px-4 pb-3.5">
          <p style={{ color: C.muted, fontFamily: F.body, fontSize: T.small, lineHeight: 1.6 }}>{card.body}</p>
          <p className="mt-1.5" style={{ color: C.faint, fontFamily: F.body, fontSize: T.caption }}>{card.source}</p>
        </div>
      )}
    </div>
  );
}

/** Which cities have permit history loaded, straight from the database. */
function usePermitCoverage() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let live = true;
    supabase
      .from("city_data_coverage")
      .select("city_name, has_permit_records, permit_record_count, last_updated")
      .eq("has_permit_records", true)
      .then(({ data }) => {
        if (!live) return;
        setRows((data || []).filter(r => (r.permit_record_count || 0) > 0)
          .sort((a, b) => b.permit_record_count - a.permit_record_count));
      });
    return () => { live = false; };
  }, []);
  return rows;
}

export default function Home() {
  const navigate = useNavigate();
  const { cities } = useCities();
  const history = usePermitCoverage();
  const [query, setQuery] = useState("");
  const [openLaw, setOpenLaw] = useState(null);
  const [showCoverage, setShowCoverage] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length >= 3) navigate(`/property?q=${encodeURIComponent(q)}`);
  };

  const guides = cities.filter(c => (c.permit_type_count || 0) > 0).length;

  return (
    <div style={{ background: C.ground, fontFamily: F.body, color: C.ink }}>

      {/* ── SEARCH ─────────────────────────────────────────────────── */}
      <section style={{ background: C.brand }}>
        <div className="mx-auto max-w-[720px] px-4 pb-9 pt-8 md:pb-12 md:pt-12">
          <p
            className="mb-2 uppercase"
            style={{ color: "#a9c3dd", fontFamily: F.head, fontSize: T.caption, fontWeight: 700, letterSpacing: "0.08em" }}
          >
            Broward County, Florida
          </p>
          <h1
            style={{
              color: "#ffffff", fontFamily: F.head, fontSize: "clamp(28px, 6vw, 40px)", fontWeight: 800,
              letterSpacing: "-0.02em", lineHeight: 1.1, textWrap: "balance",
            }}
          >
            Look up any property&rsquo;s permit history
          </h1>
          <p className="mt-3" style={{ color: "#d4e2ef", fontSize: T.lead, lineHeight: 1.5, maxWidth: 560 }}>
            See every permit on file, what&rsquo;s still open, and how to close it, before you buy, build or sell.
          </p>

          <form
            onSubmit={submit}
            role="search"
            className="mt-6 flex flex-wrap items-center gap-2 p-2"
            style={{ background: C.surface, borderRadius: 14, boxShadow: SHADOW }}
          >
            <div className="flex min-w-0 flex-[1_1_240px] items-center gap-2 px-2">
              <Search className="h-5 w-5 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
              <label htmlFor="home-address" className="sr-only">Street address or folio number</label>
              <input
                id="home-address"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Street address or folio number"
                autoComplete="street-address"
                className="h-12 min-w-0 flex-1 bg-transparent focus:outline-none"
                style={{ fontFamily: F.body, fontSize: T.lead, color: C.ink }}
              />
            </div>
            <button
              type="submit"
              disabled={query.trim().length < 3}
              className="h-12 flex-[1_0_auto] px-6 text-white transition-opacity disabled:opacity-50 sm:flex-none"
              style={{ background: C.ok, borderRadius: 10, fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}
            >
              Check permits
            </button>
          </form>
          <p className="mt-3" style={{ color: "#a9c3dd", fontSize: T.small }}>
            Free to search. No account needed.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[720px] space-y-8 px-4 pb-12 pt-7">

        {/* ── WHAT THE REPORT SHOWS ─────────────────────────────────── */}
        <Section title="What you get for an address">
          <Card>
            <ul className="grid sm:grid-cols-3">
              {WHAT_YOU_SEE.map((w, i) => (
                <li
                  key={w.title}
                  className={`flex gap-3 p-4 ${i > 0 ? "border-t sm:border-l sm:border-t-0" : ""}`}
                  style={{ borderColor: C.line }}
                >
                  <w.icon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.brand }} aria-hidden="true" />
                  <span>
                    <span className="block" style={{ fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}>{w.title}</span>
                    <span className="block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>{w.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>

        {/* ── WHO IT'S FOR ──────────────────────────────────────────── */}
        <Section title="Who uses Open Permit">
          <div className="grid gap-3 sm:grid-cols-2">
            {WHO.map(w => (
              <Card key={w.title}>
                <div className="flex gap-3 p-4">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center"
                    style={{ background: C.brandSoft, borderRadius: 10 }}
                  >
                    <w.icon className="h-5 w-5" style={{ color: C.brand }} aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>{w.title}</span>
                    <span className="block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>{w.body}</span>
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </Section>

        {/* ── SUPPORTING TOOLS ──────────────────────────────────────── */}
        <Section title="Planning work?">
          <Card>
            {TOOLS.map((t, i) => (
              <Link
                key={t.to}
                to={t.to}
                className="flex items-center gap-3.5 px-4 py-3.5 no-underline transition-colors hover:bg-[#f7f9fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
                style={{ borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center"
                  style={{ background: C.brandSoft, borderRadius: 10 }}
                >
                  <t.icon className="h-5 w-5" style={{ color: C.brand }} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block" style={{ color: C.ink, fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>{t.title}</span>
                  <span className="block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.45 }}>{t.sub}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.faint }} aria-hidden="true" />
              </Link>
            ))}
          </Card>
        </Section>

        {/* ── FLORIDA RULES ─────────────────────────────────────────── */}
        <Section title="Worth knowing, wherever you are in Florida">
          <Card>
            {LAW_CARDS.map((card, i) => (
              <LawCard key={card.title} card={card} open={openLaw === i} onToggle={() => setOpenLaw(openLaw === i ? null : i)} />
            ))}
          </Card>
        </Section>

        {/* ── COVERAGE ──────────────────────────────────────────────── */}
        <Card>
          <button
            onClick={() => setShowCoverage(v => !v)}
            aria-expanded={showCoverage}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <span className="min-w-0 flex-1">
              <span className="block" style={{ color: C.ink, fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}>
                {history.length > 0
                  ? `Permit history loaded for ${history.length} ${history.length === 1 ? "city" : "cities"} so far`
                  : "Where we have permit history"}
              </span>
              <span className="block" style={{ color: C.muted, fontSize: T.caption }}>
                {guides > 0 ? `Permit requirements for ${guides} Broward cities. More permit history is added city by city.` : "More cities are added as their records come in."}
              </span>
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 transition-transform"
              style={{ color: C.faint, transform: showCoverage ? "rotate(180deg)" : "none" }}
              aria-hidden="true"
            />
          </button>
          {showCoverage && history.length > 0 && (
            <ul className="px-4 pb-3" style={{ borderTop: `1px solid ${C.line}` }}>
              {history.map(r => (
                <li key={r.city_name} className="flex items-baseline justify-between gap-3 py-2" style={{ borderBottom: `1px solid ${C.line}` }}>
                  <span style={{ fontSize: T.small, fontWeight: 600 }}>{r.city_name}</span>
                  <span style={{ color: C.muted, fontSize: T.caption, fontVariantNumeric: "tabular-nums" }}>
                    {Number(r.permit_record_count).toLocaleString()} permits
                    {r.last_updated ? ` · updated ${new Date(r.last_updated + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p style={{ color: C.faint, fontSize: T.caption, lineHeight: 1.6 }}>
          Open Permit is a guide, not a permitting authority. Records come from public city and county data and can lag
          behind the city&rsquo;s own system. Confirm anything that matters with your city&rsquo;s building department.
        </p>
      </div>
    </div>
  );
}
