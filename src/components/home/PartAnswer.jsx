import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { X, Phone, ExternalLink, FileText, ChevronRight, HardHat } from "lucide-react";
import { fetchPermitTypes } from "@/lib/permitTypes";
import { matchPermits } from "@/lib/houseParts";
import { useDocumentExplainers, explainDocument } from "@/lib/documentExplainers";
import { C, F, T } from "@/lib/theme";

const head = { fontFamily: F.head, fontWeight: 800, letterSpacing: "-0.01em" };

function Note({ children, tone = "plain" }) {
  const warn = tone === "warn";
  return (
    <p className="px-4 py-3" style={{ background: warn ? C.warnSoft : C.ground, color: warn ? C.warn : C.muted, borderRadius: 10, fontSize: T.small, lineHeight: 1.5 }}>
      {children}
    </p>
  );
}

function CityContact({ city, row }) {
  const phone = row?.building_department_phone;
  const portal = row?.portal_url;
  if (!phone && !portal) return null;
  const cls = "flex h-12 flex-1 basis-[200px] items-center justify-center gap-2 px-4 no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  const font = { borderRadius: 10, fontFamily: F.head, fontSize: T.body, fontWeight: 700 };
  return (
    <div className="flex flex-wrap gap-2">
      {phone && (
        <a href={`tel:${phone.replace(/[^0-9]/g, "")}`} className={cls} style={{ ...font, background: C.brand, color: "#ffffff" }}>
          <Phone className="h-4 w-4" aria-hidden="true" /> Call {phone}
        </a>
      )}
      {portal && (
        <a href={portal} target="_blank" rel="noopener noreferrer" className={cls} style={{ ...font, background: C.brandSoft, color: C.brand }}>
          <ExternalLink className="h-4 w-4" aria-hidden="true" /> {city} permit site
        </a>
      )}
    </div>
  );
}

function Documents({ documents, city }) {
  const explainers = useDocumentExplainers();
  const items = documents.map(doc => ({ doc, plain: explainDocument(doc, explainers, city) }));
  // "The application form" twice in one list tells nobody anything, so
  // repeats keep the city's own name.
  const count = {};
  items.forEach(({ plain }) => { if (plain) count[plain.plain_name] = (count[plain.plain_name] || 0) + 1; });
  return (
    <ul className="space-y-3">
      {items.map(({ doc, plain }, i) => {
        const title = plain && count[plain.plain_name] === 1 ? plain.plain_name : doc;
        return (
          <li key={i} className="flex gap-3">
            <FileText className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.brand }} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block" style={{ fontSize: T.body, fontWeight: 600, lineHeight: 1.4 }}>{title}</span>
              {title !== doc && (
                <span className="block" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.45 }}>City calls it: {doc}</span>
              )}
              {plain?.download_url && (
                <a href={plain.download_url} target="_blank" rel="noopener noreferrer" style={{ color: C.brand, fontSize: T.small, fontWeight: 700 }}>
                  Where to find it
                </a>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function More({ title, items }) {
  if (!items?.length) return null;
  return (
    <details style={{ borderTop: `1px solid ${C.line}` }}>
      <summary className="cursor-pointer py-3" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>
        {title} ({items.length})
      </summary>
      <ul className="list-disc space-y-2 pb-4 pl-5" style={{ color: C.muted, fontSize: T.small, lineHeight: 1.5 }}>
        {items.map((t, i) => <li key={i}>{t}</li>)}
      </ul>
    </details>
  );
}

function Answer({ part, city, row }) {
  const [index, setIndex] = useState(0);
  const { data: permits = [], isPending } = useQuery({
    queryKey: ["supabase-permit-types", city],
    queryFn: () => fetchPermitTypes(city),
    staleTime: 5 * 60 * 1000,
  });

  if (isPending || !row) return <p role="status" style={{ color: C.muted, fontSize: T.body }}>Getting {city}&rsquo;s rules…</p>;

  const found = matchPermits(part, permits);
  const permit = found.permits[index] || found.permits[0];

  if (!permit) {
    // fetchPermitTypes returns [] on failure too, so check whether this city
    // is meant to have permits before telling someone we don't cover it.
    const failed = permits.length === 0 && (row.permit_type_count || 0) > 0;
    return (
      <div className="space-y-4">
        <Note tone="warn">
          {failed
            ? `We couldn't load ${city}'s rules just now. Check your connection and try again, or ask the city.`
            : `We don't have ${city}'s rules for this yet. That doesn't mean you can skip the permit, so ask the city before you start.`}
        </Note>
        <CityContact city={city} row={row} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {found.closest && (
        <Note tone="warn">
          {city} doesn&rsquo;t list this one separately. The closest permit we have is below, so confirm it with the city.
        </Note>
      )}

      {found.permits.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Which permit">
          {found.permits.map((p, i) => (
            <button
              key={p.id || p.name}
              type="button"
              onClick={() => setIndex(i)}
              aria-pressed={p === permit}
              className="min-h-[40px] px-3 py-1.5 text-left"
              style={{
                background: p === permit ? C.brand : C.brandSoft, color: p === permit ? "#ffffff" : C.brand,
                borderRadius: 10, fontFamily: F.head, fontSize: T.small, fontWeight: 700,
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div>
        <p style={{ color: C.muted, fontSize: T.small }}>Ask the city for this permit</p>
        <p style={{ ...head, fontSize: T.lead }}>{permit.name}</p>
        {permit.description && <p className="mt-1" style={{ color: C.muted, fontSize: T.body, lineHeight: 1.5 }}>{permit.description}</p>}
        {permit.typical_timeline && <p className="mt-1" style={{ fontSize: T.small, fontWeight: 600 }}>Usual wait: {permit.typical_timeline}</p>}
      </div>

      <div>
        <h3 className="mb-3" style={{ ...head, fontSize: T.lead }}>What you&rsquo;ll need</h3>
        {permit.documents_needed.length > 0
          ? <Documents documents={permit.documents_needed} city={city} />
          : <Note>We don&rsquo;t have a document list for this one. The city can tell you what to bring.</Note>}
      </div>

      <div>
        <More title="Rules to know" items={permit.typical_requirements} />
        <More title="Inspections" items={permit.inspections_required} />
        <Link
          to={`/PermitInfo?permit=${encodeURIComponent(permit.name)}&city=${encodeURIComponent(city)}`}
          className="flex items-center gap-2 py-3 no-underline"
          style={{ borderTop: `1px solid ${C.line}`, color: C.brand, fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}
        >
          <span className="flex-1">See the full permit page</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link
          to="/contractors"
          className="flex items-center gap-2 py-3 no-underline"
          style={{ borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}`, color: C.brand, fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}
        >
          <HardHat className="h-4 w-4" aria-hidden="true" /><span className="flex-1">Find a licensed contractor</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <CityContact city={city} row={row} />
      <p style={{ color: C.muted, fontSize: T.caption, lineHeight: 1.5 }}>
        Small repairs are sometimes exempt, and rules change. The city has the final say.
      </p>
    </div>
  );
}

/** What one part of the house needs, in one city. Asks for the city first. */
export default function PartAnswer({ part, city, cities, onCity, onClose }) {
  const ref = useRef(null);

  // showModal() brings focus trapping, Escape and focus return for free.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; dialog.close(); };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="part-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[560px] overflow-y-auto rounded-t-2xl p-0 backdrop:bg-black/50 md:my-auto md:rounded-2xl"
      style={{ background: C.surface, color: C.ink, fontFamily: F.body }}
    >
      <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-3" style={{ background: C.surface, borderBottom: `1px solid ${C.line}` }}>
        <h2 id="part-title" className="min-w-0 flex-1" style={{ ...head, fontSize: T.title }}>
          {part.label}{city && <span style={{ color: C.muted, fontWeight: 600 }}> in {city}</span>}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center focus-visible:outline-none focus-visible:ring-2"
          style={{ background: C.ground, borderRadius: 10 }}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5">
        {city ? (
          <Answer key={city} part={part} city={city} row={cities.find(c => c.name === city)} />
        ) : (
          <div>
            <label htmlFor="part-city" className="block" style={{ ...head, fontSize: T.lead }}>Which city is the house in?</label>
            <p className="mb-3 mt-1" style={{ color: C.muted, fontSize: T.body }}>Every city has its own rules.</p>
            <select
              id="part-city"
              value=""
              onChange={(e) => onCity(e.target.value)}
              className="h-12 w-full cursor-pointer px-3"
              style={{ background: C.surface, border: `1px solid ${C.faint}`, borderRadius: 10, fontSize: T.lead }}
            >
              <option value="" disabled>Choose your city</option>
              {cities.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </div>
        )}
      </div>
    </dialog>
  );
}
