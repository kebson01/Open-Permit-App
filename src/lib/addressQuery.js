/**
 * lib/addressQuery.js — turns a typed address into a search of county records.
 *
 * The property roll writes "920 NW 42 TER". People write "920 Northwest 42nd
 * Terrace, Coconut Creek". So search for the few ways the roll could have it,
 * likeliest first. It isn't fully consistent: "STATE ROAD 7" is spelled out.
 * Plain patterns, not one regex: a regex took 3 seconds and hit the time limit.
 */

/** City codes used by the Broward property roll. */
export const CITY_BY_CODE = {
  BC: "Broward County", CK: "Coconut Creek", CS: "Coral Springs", CY: "Cooper City",
  DB: "Deerfield Beach", DN: "Dania Beach", DV: "Davie", FL: "Fort Lauderdale",
  HA: "Hallandale Beach", HB: "Hillsboro Beach", HW: "Hollywood", LH: "Lauderhill",
  LL: "Lauderdale Lakes", LP: "Lighthouse Point", LS: "Lauderdale-by-the-Sea",
  LZ: "Lazy Lake", MG: "Margate", MM: "Miramar", NL: "North Lauderdale",
  OP: "Oakland Park", PA: "Parkland", PB: "Pompano Beach", PI: "Pembroke Pines",
  PK: "Pembroke Park", PL: "Plantation", SL: "Sea Ranch Lakes", SU: "Sunrise",
  SW: "Southwest Ranches", TM: "Tamarac", WM: "Wilton Manors", WP: "West Park", WS: "Weston",
};

const DIRECTIONS = [
  ["NW", "NORTHWEST"], ["NE", "NORTHEAST"], ["SW", "SOUTHWEST"], ["SE", "SOUTHEAST"],
  ["N", "NORTH"], ["S", "SOUTH"], ["E", "EAST"], ["W", "WEST"],
];
/** [how the roll shortens it, how it spells it out, other ways people type it] */
const STREET_WORDS = [
  ["AVE", "AVENUE", "AV", "AVEN"], ["ST", "STREET", "STR"], ["TER", "TERRACE", "TERR"],
  ["CT", "COURT", "CRT"], ["DR", "DRIVE", "DRV"], ["RD", "ROAD"], ["LN", "LANE"], ["PL", "PLACE"],
  ["BLVD", "BOULEVARD", "BVD", "BLV"], ["CIR", "CIRCLE", "CIRC"], ["WAY", "WAY", "WY"],
  ["HWY", "HIGHWAY"], ["PKWY", "PARKWAY", "PKY"], ["MNR", "MANOR"], ["TRL", "TRAIL", "TR"],
  ["PT", "POINT"], ["BND", "BEND"], ["SQ", "SQUARE"], ["CV", "COVE"], ["EXPY", "EXPRESSWAY"],
  ["ALY", "ALLEY"], ["PLAZA", "PLAZA", "PLZ"], ["LAKE", "LAKE", "LK"], ["ISLAND", "ISLAND", "IS"],
  ["FORT", "FT"], ["RIDGE", "RIDGE", "RDG"], ["HEIGHTS", "HEIGHTS", "HTS"],
];
const NUMBER_WORDS = [
  "FIRST", "SECOND", "THIRD", "FOURTH", "FIFTH", "SIXTH", "SEVENTH", "EIGHTH", "NINTH", "TENTH",
  "ELEVENTH", "TWELFTH", "THIRTEENTH", "FOURTEENTH", "FIFTEENTH", "SIXTEENTH", "SEVENTEENTH",
  "EIGHTEENTH", "NINETEENTH", "TWENTIETH",
];
const CITY_NICKNAMES = {
  "FT LAUDERDALE": "FL", "LAUDERDALE BY THE SEA": "LS", POMPANO: "PB", DEERFIELD: "DB",
  HALLANDALE: "HA", DANIA: "DN", "PEMBROKE PNES": "PI",
};

const directions = new Map(DIRECTIONS.flatMap(group => group.map(word => [word, group])));
const streetWords = new Map(STREET_WORDS.flatMap(group => group.map(word => [word, group])));
const MAX_WAYS = 6;

const clean = (text) => text.toUpperCase()
  .replace(/\./g, "").replace(/[^A-Z0-9#\- ]+/g, " ").replace(/\s+/g, " ").trim();

const cityNames = [
  ...Object.entries(CITY_BY_CODE).map(([code, name]) => [clean(name), code]),
  ...Object.entries(CITY_NICKNAMES),
].sort((a, b) => b[0].length - a[0].length);

/** Takes "FL 33066", "USA" and a city name off the end. */
function splitCity(text) {
  let street = text.replace(/ (USA|US|UNITED STATES)$/, "").replace(/ \d{5}(-?\d{4})?$/, "").replace(/ (FL|FLORIDA)$/, "");
  const found = cityNames.find(([name]) => street.endsWith(` ${name}`));
  if (!found) return { street, cityCode: null };
  const rest = street.slice(0, -found[0].length - 1);
  // "1000 Coconut Creek" is a street name being typed, not a number and a city.
  const hasStreet = rest.split(" ").slice(1).some(w => !directions.has(w));
  return hasStreet ? { street: rest, cityCode: found[1] } : { street, cityCode: null };
}

/** The ways the roll might write one word, likeliest first. */
function waysToWrite(word, index, words) {
  const spelled = NUMBER_WORDS.indexOf(word);
  if (spelled >= 0) return [`${spelled + 1}`, word];
  const number = word.match(/^(\d+)(ST|ND|RD|TH)$/);
  if (number) return [number[1]];
  if (directions.has(word)) return [...new Set([directions.get(word)[0], word])];
  const group = streetWords.get(word);
  if (!group) return [word];
  const [short, long] = group;
  if (index === words.length - 1) return [...new Set([short, long])];
  // Mid-name it's usually spelled out: STATE ROAD 7, SAINT ANDREWS RD.
  return [...new Set(word === "ST" ? ["SAINT", "ST"] : [long, short])];
}

/** Every combination, those using the fewest second choices first. */
function combine(words) {
  let ways = [{ text: "", cost: 0 }];
  words.forEach((word, i) => {
    ways = ways.flatMap(({ text, cost }) =>
      waysToWrite(word, i, words).map((w, rank) => ({ text: text ? `${text} ${w}` : w, cost: cost + rank })));
    ways = ways.sort((a, b) => a.cost - b.cost).slice(0, MAX_WAYS);
  });
  return ways.map(w => w.text);
}

/**
 * Returns null when the text isn't an address (a folio number or a name).
 * Otherwise `tries` holds sets of patterns to search in turn: the address as
 * typed, then allowing for a unit letter or a direction that was left out.
 */
export function parseAddress(input) {
  const [first, ...afterComma] = input.split(/[,\n]/);
  const tail = clean(afterComma.join(" "));
  // After a comma the city can stand alone, so give splitCity a street to keep.
  const { street: withUnit, cityCode } = tail
    ? { street: clean(first), cityCode: splitCity(`1 X ${tail}`).cityCode }
    : splitCity(clean(first));

  const street = withUnit
    .replace(/ (APT|APARTMENT|UNIT|STE|SUITE|NO) ?#? ?[A-Z0-9-]+$/, "").replace(/ # ?[A-Z0-9-]+$/, "")
    .replace(/\b(NORTH|SOUTH) (EAST|WEST)\b/g, "$1$2").replace(/\b([NS]) ([EW])\b/g, "$1$2");
  const words = street.split(" ").filter(Boolean);

  const isOrdinal = /^\d+(ST|ND|RD|TH)$/.test(words[0] || "");
  const hasHouse = !isOrdinal && words.length > 1 && /^\d+(-?[A-Z]|#\w+)?$/.test(words[0]);
  const numberedStreet = words.some(w => /^\d/.test(w)) && words.some(w => directions.has(w) || streetWords.has(w));
  if (!hasHouse && !numberedStreet) return null;

  // A street number must match whole: "NW 4" is not NW 42.
  const endsInNumber = /\d(ST|ND|RD|TH)?$/.test(words[words.length - 1]);
  const open = (text) => (endsInNumber ? [text, `${text} %`] : [`${text}%`]);

  if (!hasHouse) return { tries: [combine(words).flatMap(w => open(`% ${w}`))], cityCode };

  const [house, ...rest] = words;
  const streets = combine(rest);
  const tries = [streets.flatMap(w => open(`${house} ${w}`))];
  const second = [];
  if (/^\d+$/.test(house)) for (const w of streets.slice(0, 2)) second.push(...open(`${house}-_ ${w}`), ...open(`${house}#% ${w}`));
  if (!directions.has(rest[0])) for (const w of streets.slice(0, 2)) second.push(...open(`${house} _ ${w}`), ...open(`${house} __ ${w}`));
  if (second.length) tries.push(second);
  return { tries, cityCode };
}

const isWhole = (pattern, address) =>
  new RegExp(`^${pattern.replace(/ ?%$/, "").replace(/%/g, ".*").replace(/_/g, ".")}$`, "i").test(address);

/** Narrows to the city that was typed, then to complete addresses, if any. */
export function pickMatches(rows, patterns, cityCode) {
  const inCity = cityCode ? rows.filter(r => r.SITUS_CITY === cityCode) : [];
  const pool = inCity.length ? inCity : rows;
  const whole = pool.filter(r => patterns.some(p => isWhole(p, r.full_address)));
  return whole.length ? whole : pool;
}
