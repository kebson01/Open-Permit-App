/**
 * lib/houseParts.js — from "I tapped the fence" to the right permit.
 *
 * Cities name the same permit differently ("Re-Roof / Roofing Permit",
 * "Re-Roof — Shingle") and their `map_zone` values were loaded in two
 * vocabularies ("hvac" and "ac_unit", "roof" and "solar_panels"). Matching on
 * map_zone alone opened the roofing permit when someone tapped solar panels,
 * and nothing at all for the A/C in most cities. So parts match on the
 * permit's name instead.
 *
 * `match` is the permit for that part. `near` is the closest thing to offer
 * when a city has no separate entry; callers must say it is only the closest.
 */
export const HOUSE_PARTS = [
  { id: "roof",       label: "Roof",                zones: ["Roof / Re-Roof"],         match: /\broof/i },
  { id: "solar",      label: "Solar panels",        zones: ["Solar Panels"],           match: /\bsolar\b/i },
  { id: "windows",    label: "Windows",             zones: ["Window Replacement"],     match: /\bwindows?\b/i },
  { id: "doors",      label: "Doors",               zones: ["Door Replacement"],       match: /front door|window.*door|^door/i },
  { id: "garage",     label: "Garage door",         zones: ["Garage Door"],            match: /garage/i, near: /window.*door/i },
  { id: "ac",         label: "Air conditioner",     zones: ["A/C Replacement"],        match: /\bA\/C\b/i },
  { id: "electrical", label: "Electrical panel",    zones: ["Electrical Service"],     match: /electrical (panel|service)/i },
  { id: "pool",       label: "Pool",                zones: ["Pool & Spa"],             match: /new pool|pool \/ spa/i },
  { id: "pool-pump",  label: "Pool pump",           zones: ["Pool Equipment"],         match: /pool (equipment|pump)/i, near: /pool heater|new pool|pool \/ spa/i },
  { id: "driveway",   label: "Driveway or walkway", zones: ["Driveway (Paver)", "Driveway / Walkway", "Walkway / Sidewalk"], match: /driveway|flat ?work|sidewalk/i },
  { id: "fence",      label: "Fence",               zones: ["Fence / Gate"],           match: /\bfence\b/i },
  { id: "patio",      label: "Patio",               zones: ["Patio / Slab"],           match: /\bpatio\b|\bslab\b|flat ?work/i, near: /driveway/i },
  { id: "covered-patio", label: "Covered patio",    zones: ["Covered Patio"],          match: /covered patio/i, near: /\baddition\b/i },
  { id: "pergola",    label: "Pergola",             zones: ["Pergola"],                match: /pergola|gazebo/i, near: /\bshed\b|accessory/i },
  // Indoor parts, used by the Permit Guide's floor plan.
  { id: "remodel",    label: "Remodel",             zones: ["Residential Remodel"],    match: /remodel|alteration/i },
  { id: "addition",   label: "Addition",            zones: ["Residential Addition"],   match: /\baddition\b/i },
  { id: "plumbing",   label: "Plumbing",            zones: ["Plumbing"],               match: /^plumbing$/i, near: /water heater|remodel|alteration/i },
];

const BY_ZONE = new Map(HOUSE_PARTS.flatMap(p => p.zones.map(z => [z, p])));

export function partForZone(zoneLabel) {
  return BY_ZONE.get(zoneLabel) || null;
}

/** A homeowner's answer should not open on a commercial-only permit. */
const commercialOnly = (name) => /commercial/i.test(name) && !/residential/i.test(name);

/** @returns {{ permits: object[], closest: boolean }} */
export function matchPermits(part, permits = []) {
  const usable = permits.filter(p => p.name && !commercialOnly(p.name));
  const exact = usable.filter(p => part.match.test(p.name));
  if (exact.length > 0) return { permits: exact, closest: false };
  const near = part.near ? usable.filter(p => part.near.test(p.name)) : [];
  return { permits: near, closest: near.length > 0 };
}
