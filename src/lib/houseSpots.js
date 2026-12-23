/**
 * lib/houseSpots.js — the detailed house on the All permits page.
 *
 * Home keeps to the dozen things people ask about most. This page lists every
 * permit a city issues, so its house has a spot for each of them, including
 * things hidden indoors, which sit where they would be: the water heater is in
 * the garage. Coordinates are in the pictures' own units (see HOUSE_VIEWS);
 * keep dots about 97 apart, which is a 24px finger target on a phone.
 *
 * `label` names the thing you can see, not the city's category for it, and
 * `jobs` says what work it covers: "Plumbing" alone tells a homeowner nothing.
 *
 * Ids shared with houseParts.js light up that part's traced outline too.
 */
import { HOUSE_PARTS } from "@/lib/houseParts";

const matchOf = (id) => HOUSE_PARTS.find(p => p.id === id).match;

export const HOUSE_SPOTS = [
  { id: "roof", label: "Roof", match: matchOf("roof"), front: [880, 395], back: [530, 165],
    jobs: "Replacing the roof, repairing part of it, or changing the roofing material." },
  { id: "solar", label: "Solar panels", match: matchOf("solar"), front: [795, 190],
    jobs: "Putting solar panels on the roof." },
  { id: "windows", label: "Windows", match: matchOf("windows"), front: [425, 322], back: [523, 297],
    jobs: "Replacing windows, including with impact glass." },
  { id: "shutters", label: "Hurricane shutters", match: /shutter/i, front: [768, 315],
    jobs: "Adding or replacing storm shutters or panels." },
  { id: "doors", label: "Doors", match: /front door|window.*door|^door/i, front: [610, 535], back: [770, 300],
    jobs: "Replacing a front, back or sliding glass door." },
  { id: "garage", label: "Garage door", match: matchOf("garage"), front: [300, 423],
    jobs: "Replacing the garage door." },
  { id: "water-heater", label: "Water heater", match: /water heater/i, front: [289, 520],
    jobs: "Replacing a water heater, tank or tankless." },
  { id: "remodel", label: "Kitchen, bathroom or inside walls", match: /remodel|alteration/i, front: [790, 510],
    jobs: "Remodeling a kitchen or bathroom, or adding, moving or removing inside walls." },
  { id: "plumbing", label: "Outdoor faucet and water pipes", match: /^plumbing$/i, back: [520, 532],
    jobs: "Adding a faucet, sink, shower or toilet, or replacing or moving water and drain pipes, inside or out." },
  { id: "ac", label: "Air conditioner", match: matchOf("ac"), front: [1037, 607], back: [170, 508],
    jobs: "Replacing the air conditioner, outside unit or inside unit." },
  { id: "electrical", label: "Electrical panel", match: matchOf("electrical"), front: [1000, 488],
    jobs: "Replacing the breaker box or bringing in more power." },
  { id: "generator", label: "Backup generator", match: /generator/i, front: [1110, 543],
    jobs: "Installing a generator that stays in place and powers the house." },
  { id: "gas", label: "Gas meter and pipes", match: /\bgas (line|system)/i, front: [946, 572],
    jobs: "Adding, moving or extending a gas line, such as for a stove, dryer, pool heater or generator." },
  { id: "alarm", label: "Security and fire alarms", match: /alarm|^sprinkler system/i, front: [535, 472], nameBelow: true,
    jobs: "Installing a security alarm, fire alarm or fire sprinklers." },
  { id: "addition", label: "Room addition", match: matchOf("addition"), front: [965, 330], back: [1115, 330],
    jobs: "Adding a room or making the house bigger." },
  { id: "new-home", label: "New house or teardown", match: /new construction|residential construction|demolition|building\/structure/i, front: [425, 215], back: [700, 120],
    jobs: "Building a new house, or tearing down all or part of one." },
  { id: "driveway", label: "Driveway or walkway", match: matchOf("driveway"), front: [150, 610],
    jobs: "Adding, widening or replacing a driveway or walkway." },
  { id: "drainage", label: "Storm drain and swale", match: /swale|drainage/i, front: [227, 721],
    jobs: "Changing how rain water drains, including the grassy dip (swale) by the street." },
  { id: "irrigation", label: "Lawn sprinklers", match: /irrigation/i, front: [875, 722],
    jobs: "Installing or replacing a lawn sprinkler system." },
  { id: "tree", label: "Tree removal", match: /\btree\b/i, front: [60, 250], back: [1185, 165],
    jobs: "Taking down a tree." },
  { id: "pool", label: "Pool", match: /\bpool\b(?!.*(deck|heater|enclosure|equipment|pump))/i, front: [1210, 520], back: [680, 650],
    jobs: "Building a new pool or resurfacing one." },
  { id: "hot-tub", label: "Hot tub or spa", match: /hot tub|\bspa\b/i, back: [500, 628],
    jobs: "Adding a hot tub or spa, built in or portable." },
  { id: "pool-pump", label: "Pool heater and equipment", match: /pool (heater|equipment|pump)/i, back: [288, 615],
    jobs: "Adding or replacing a pool heater or other pool equipment." },
  { id: "screen", label: "Screened patio or pool cage", match: /screen|enclosure/i, back: [715, 450],
    jobs: "Screening in a patio or pool." },
  { id: "patio", label: "Patio, slab or deck", match: /\bpatio\b|\bslab\b|flat ?work|^deck/i, back: [760, 560],
    jobs: "Adding a patio, concrete slab, pavers or a deck." },
  { id: "covered-patio", label: "Covered patio", match: matchOf("covered-patio"), back: [840, 375],
    jobs: "Building a roof over a patio." },
  { id: "pergola", label: "Pergola or gazebo", match: matchOf("pergola"), back: [990, 455],
    jobs: "Building a pergola or gazebo." },
  { id: "shed", label: "Shed", match: /\bshed\b|accessory/i, back: [72, 430],
    jobs: "Putting up a storage shed." },
  { id: "fence", label: "Fence", match: matchOf("fence"), back: [150, 645],
    jobs: "Putting up or replacing a fence or gate." },
];

/** Commercial-only work isn't something to look for on a house. */
const commercialOnly = (name) => /commercial/i.test(name) && !/residential/i.test(name);

/** The spots this city has permits for, each with those permits. */
export function spotsFor(permits = []) {
  const usable = permits.filter(p => p.name && !commercialOnly(p.name));
  return HOUSE_SPOTS
    .map(spot => ({ ...spot, permits: usable.filter(p => spot.match.test(p.name)) }))
    .filter(spot => spot.permits.length > 0);
}

/**
 * What a permit is for, in plain words. Weston's "Plumbing" is described only as
 * "General plumbing installations, repairs, and modifications", so say more.
 */
export function describePermit(permit) {
  return /^plumbing$/i.test(permit.name || "")
    ? HOUSE_SPOTS.find(s => s.id === "plumbing").jobs
    : permit.description;
}
