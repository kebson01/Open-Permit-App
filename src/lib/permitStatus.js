/**
 * lib/permitStatus.js — what a permit record means for the person reading it.
 *
 * City systems use their own status words ("Active", "Submitted", "Permit
 * Complete"…). The loaders boil them down to STATUS_NORMALIZED; this file turns
 * that into the four things a buyer or owner actually needs to know, and rolls
 * a property's permits up into one answer for the top of the report.
 *
 * Rules (agreed in docs/HANDOFF-2026-12-15.md, section 4):
 *   Expired   past its expiration, no final inspection         → action
 *   Open      issued, no final inspection yet                   → action
 *   Review    applied but never issued, or status unclear       → review
 *   Closed    final inspection passed                           → fine
 *   Withdrawn cancelled or denied                               → fine
 * An open code enforcement case also counts as action, once per case.
 */

const truthy = (v) => ["true", "yes", "y", "1"].includes(String(v ?? "").trim().toLowerCase());

function isPast(dateLike) {
  if (!dateLike) return false;
  const d = new Date(String(dateLike).replace(" ", "T"));
  return !isNaN(d) && d < new Date();
}

export const KIND = {
  expired:   { label: "Expired",     level: "action" },
  open:      { label: "Open",        level: "action" },
  code:      { label: "Code case",   level: "action" },
  review:    { label: "Not issued",  level: "review" },
  unknown:   { label: "Unclear",     level: "review" },
  closed:    { label: "Closed",      level: "ok" },
  withdrawn: { label: "Withdrawn",   level: "ok" },
};

const isEnforcement = (p) => /enforcement/i.test(p.RECORD_MODULE || "");

// Weston's table holds every city record, not just permits. These say nothing
// about whether work on the property was finished: they belong to a business,
// a sale or an event.
const NOT_PERMIT_MODULE = /^(estoppel|businesstax|rentalhousing)$/i;
const NOT_PERMIT_TYPE = /^(local business tax receipt|btr$|estoppel|certificate of use|vacation rental|commercial vehicle violation|special event|arborist annual registration|zoning confirmation letter|alcohol license|extended operating hours|parking waiver|outdoor seating|temporary banner|general bond|tree trust fund|water meter)/i;

function isPermitRecord(p) {
  if (isEnforcement(p)) return true; // code cases stay in the report
  return !NOT_PERMIT_MODULE.test(p.RECORD_MODULE || "") && !NOT_PERMIT_TYPE.test((p.PERMIT_TYPE || "").trim());
}

/**
 * Split a property's raw records into the ones the report judges and the rest.
 * A permit covering several parcels is stored once per parcel, so repeats of a
 * record number are collapsed, keeping the row for this property.
 */
export function splitRecords(records, folio) {
  const byId = new Map();
  for (const r of records) {
    const key = r.RECORD_ID || `row-${r.id}`;
    if (!byId.has(key) || r.PARCEL_NBR === folio) byId.set(key, r);
  }
  const unique = [...byId.values()];
  return {
    permits: unique.filter(isPermitRecord),
    other: unique.filter(r => !isPermitRecord(r)),
    // HAS_OPEN_CODE_CASE describes the property and is copied onto every one
    // of its records, so it is read here and never per permit.
    openCodeCase: records.some(r => truthy(r.HAS_OPEN_CODE_CASE)),
  };
}

/** One permit record → one of the KIND keys. */
export function classifyPermit(p) {
  const s = String(p.STATUS_NORMALIZED || "").trim().toLowerCase();
  if (s === "completed") return "closed";
  if (s === "cancelled" || s === "denied") return "withdrawn";
  if (s === "expired") return "expired";
  if (s === "active") {
    if (isEnforcement(p)) return "code";
    // Some cities (Sunrise) publish an expiration date but leave the status
    // "Active" after it passes. Past expiration with no final = expired.
    if (!p.FINAL_DATE && isPast(p.EXPIRATION_DATE)) return "expired";
    return "open";
  }
  if (s === "in review") return "review";
  return "unknown";
}

/** Plain-language title for a permit: what the work was. */
export function permitTitle(p) {
  const name = (p.RECORD_NAME || "").trim();
  const type = (p.PERMIT_TYPE || "").trim();
  // Code enforcement cases live in the same table (Weston). Their type reads
  // like a permit ("Expired Permit"), so say what they are.
  if (isEnforcement(p)) {
    return `Code enforcement case: ${(type || name || "case").toLowerCase().replace(/^\w/, c => c.toUpperCase())}`;
  }
  // EnerGov's RECORD_NAME is often the review track, not the work.
  if (name && !/^private prov/i.test(name) && name.toLowerCase() !== type.toLowerCase()) {
    return type ? `${name} · ${type}` : name;
  }
  return type || name || "Permit";
}

export function permitDate(p) {
  return p.ISSUE_DATE || p.OPEN_DATE || null;
}

export function sortByDateDesc(list) {
  return [...list].sort((a, b) => String(permitDate(b) || "").localeCompare(String(permitDate(a) || "")));
}

/**
 * The property's single answer.
 * level: "action" | "review" | "clear" | "none" (no permits on file) | "nodata" (city not loaded)
 */
export function rollUp(permits, hasRecords, openCodeCase = false) {
  const counts = { expired: 0, open: 0, code: 0, review: 0, unknown: 0, closed: 0, withdrawn: 0 };
  for (const p of permits) counts[classifyPermit(p)]++;
  // The city flagged a case but its record isn't in the list: still say so.
  if (openCodeCase && counts.code === 0) counts.code = 1;
  const action = counts.expired + counts.open + counts.code;
  const review = counts.review + counts.unknown;

  let level;
  if (!hasRecords) level = "nodata";
  else if (action > 0) level = "action";
  else if (permits.length === 0) level = "none";
  else if (review > 0) level = "review";
  else level = "clear";

  return { level, counts, action, review, total: permits.length };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function rollUpText({ level, counts, review, total }, city) {
  switch (level) {
    case "action": {
      const bits = [];
      if (counts.expired) bits.push(plural(counts.expired, "expired permit"));
      if (counts.open) bits.push(plural(counts.open, "open permit"));
      if (counts.code) bits.push(plural(counts.code, "open code case"));
      return { title: "Action needed", detail: `${bits.join(", ")} on file` };
    }
    case "review":
      return {
        title: "Worth a look",
        detail: `${plural(review, "record")} not issued yet or with an unclear status`,
      };
    case "clear":
      return { title: "No open permits", detail: `All ${plural(total, "permit")} on file are closed` };
    case "none":
      return { title: "No permits on file", detail: `${city || "The city"} has no permits recorded for this property` };
    default:
      return {
        title: "Permit history not available yet",
        detail: `We haven't loaded ${city || "this city"}'s permit records yet`,
      };
  }
}

/** Steps to clear one record, by kind. Kept general: cities differ. */
export function closeOutSteps(kind, { city, phone, recordId }) {
  const dept = `the ${city || "city"} building department${phone ? ` at ${phone}` : ""}`;
  const ref = recordId ? ` and give them permit ${recordId}` : "";
  switch (kind) {
    case "expired":
      return [
        `Call ${dept}${ref}. Ask what it takes to renew or reactivate it. Many cities allow this, sometimes for a fee.`,
        "The contractor on the permit, or a new one if they're gone, finishes any remaining work and schedules the inspections.",
        "When the final inspection passes, the city closes the permit.",
      ];
    case "open":
      return [
        "Ask whoever pulled the permit (the contractor, or the owner) to schedule the remaining inspections.",
        `If the contractor is no longer around, ${dept} can explain how to change the contractor on the permit.`,
        "When the final inspection passes, the city closes the permit.",
      ];
    case "code":
      return [
        `Contact ${city || "the city"}'s code compliance office${recordId ? ` and give them case ${recordId}` : ""}.`,
        "Ask what's needed to bring the property into compliance and close the case.",
      ];
    case "review":
      return [
        "An application was filed but hasn't been issued.",
        "If the work is still planned, the applicant follows up with the city.",
        `If nobody is pursuing it anymore, ask ${dept} to withdraw it so it doesn't linger on the record.`,
      ];
    default:
      return [`The city's record doesn't show a clear status. Call ${dept}${ref} to confirm it.`];
  }
}
