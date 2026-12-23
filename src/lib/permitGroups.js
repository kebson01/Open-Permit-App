/**
 * lib/permitGroups.js — sorting a city's permits by what someone is doing.
 *
 * Cities file permits by department (a fence is "building", a driveway is
 * "engineering"), which only helps people who already know. These groups go by
 * the project instead. They work on the permit's name because categories vary
 * from city to city for the same job.
 */
export const PERMIT_GROUPS = [
  { id: "house",     label: "Roof, windows and doors" },
  { id: "inside",    label: "Inside, A/C, electrical and plumbing" },
  { id: "yard",      label: "Yard, driveway and pool" },
  { id: "build",     label: "Additions, new homes and demolition" },
  { id: "business",  label: "Business and commercial" },
  { id: "paperwork", label: "Certificates and changes to a permit" },
];

// First match wins, so the narrower rules come first.
const RULES = [
  ["paperwork", /extension|plan revision|change of contractor|re-inspection|certificate|site plan review/i],
  ["build",     /residential \/ commercial/i],
  ["business",  /commercial|sign permit|tent|fire alarm|^sprinkler system|gate access/i],
  ["yard",      /driveway|flat ?work|paving|slab|sidewalk|swale|fence|screen|enclosure|shed|gazebo|pergola|deck|patio|tree|dock|seawall|irrigation|pool|\bspa\b|hot tub/i],
  ["build",     /new construction|residential construction|addition|demolition|building\/structure/i],
  ["house",     /roof|window|door|shutter|solar/i],
];

export function groupFor(permit) {
  const rule = RULES.find(([, pattern]) => pattern.test(permit.name || ""));
  return rule ? rule[0] : "inside";
}

// What people type, and the words cities use for it.
const SAME_AS = [
  [/^(ac|a\/c|hvac|air ?con.*|cooling)$/, ["a/c", "air condition"]],
  [/^(kitchen|bath(room)?|interior|renovat\w*|drywall)$/, ["remodel", "alteration"]],
  [/^(paver|pavers|concrete|walkway)s?$/, ["driveway", "flatwork", "flat work", "slab", "walks"]],
  [/^hot water.*|^tankless$/, ["water heater"]],
  [/^(breaker( box)?|electrical box|panel|wiring|outlet)s?$/, ["electrical"]],
  [/^(outdoor )?(faucet|spigot|hose|hose bib|sink|toilet|shower|bathtub|pipe|water pipe|water line|leak|sewer|drain pipe|plumber)s?$/, [/^plumbing$/, "remodel", "alteration"]],
  [/^(security( system| camera| alarm)?|camera|burglar alarm)s?$/, ["alarm"]],
  [/^(storm drain|drain|flooding|gutter)s?$/, ["drainage", "swale"]],
  [/^(gas (meter|pipe|stove)|propane|stove)s?$/, [/\bgas\b/]],
  [/^(gate|wall)s?$/, ["fence"]],
  [/^(carport|patio cover|porch|room)$/, ["addition"]],
  [/^(jacuzzi|spa)$/, ["pool / spa", "hot tub", "/ spa"]],
  [/^sprinklers?$/, ["irrigation"]],
];

/** Name matches only, falling back to descriptions when no name fits. */
export function searchPermits(permits, query) {
  const q = query.trim().toLowerCase();
  if (!q) return permits;
  const same = SAME_AS.filter(([p]) => p.test(q)).flatMap(([, words]) => words);
  const words = q.split(/\s+/);
  const has = (text) => words.every(w => text.includes(w));
  const byName = permits.filter(p => {
    const name = (p.name || "").toLowerCase();
    // "ac" is inside "access", so a word with known equivalents uses those.
    return same.length ? same.some(w => (w instanceof RegExp ? w.test(name) : name.includes(w))) || (q.length > 3 && has(name)) : has(name);
  });
  return byName.length ? byName : permits.filter(p => has((p.description || "").toLowerCase()));
}
