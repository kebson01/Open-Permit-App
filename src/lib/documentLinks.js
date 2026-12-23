/**
 * lib/documentLinks.js — where a checklist document can actually be opened.
 *
 * Each link lands on the document itself (or the search that finds it), never
 * on an agency's home page. When no such page is known there is no link: the
 * written "where to get it" advice does the job instead.
 *
 * The county ids come from Broward's forms pages:
 *   https://www.broward.org/CodeAppeals/FormsandContacts
 *   https://www.broward.org/recordstaxestreasury/NoticeofCommencement
 * Weston's come from https://www.westonfl.org/government/forms-for-download
 */
const county = (id, label) => ({ url: `https://www.browardcdn.org/api/public/content/${id}`, label });
const weston = (id, label) => ({ url: `https://www.westonfl.org/home/showpublisheddocument/${id}`, label });

const APPLICATION   = county("8d8d0a2a71564e149836ceaecc63343b", "Open the application (PDF)");
const WINDOW_DOOR   = county("c58cd5c0140547618be6aec44e1cc5d1", "Open the schedule (PDF)");
const AC_CHANGEOUT  = county("fc6aacabb4f54660af063aad98561b31", "Open the form (PDF)");
const WATER_HEATER  = county("78687bcaedb1474c96213a003e492085", "Open the form (PDF)");
const INSPECTOR     = county("556efa3af78845b8aa1411cbedd0fb40", "Open the form (PDF)");
const COMMENCEMENT  = county("8dc533cc963944f6a087bd542a158521", "Open the form (PDF)");
const ROOF_8TH      = county("985cf2b53e21453eb1732bd5d7843a65", "Open the roofing form (PDF)");
const ROOF_9TH      = county("2dfc69e78125406db05cfe722130a80d", "Open the roofing form (PDF)");
const STATE_LICENSE = { url: "https://www.myfloridalicense.com/portalsearches/VerifyLicensee", label: "Look up a contractor's license" };
const FL_APPROVALS  = { url: "https://www.floridabuilding.org/pr/pr_app_srch.aspx", label: "Search Florida product approvals" };
const MIAMI_DADE    = { url: "https://www.miamidade.gov/building/pc-search_app.asp", label: "Search Miami-Dade approvals (NOA)" };

// The 9th Edition Florida Building Code, and its roofing form, take over for
// applications made on or after December 31, 2026.
const NINTH_EDITION = new Date(2026, 11, 31);

const WESTON_FORMS = [
  [/uniform building permit application packet/, weston(520, "Open the packet (PDF)")],
  [/lot coverage calculation/, weston(542, "Open the form (PDF)")],
  [/owner'?s?'? notification form/, weston(7087, "Open the form (PDF)")],
];

// Applications that are a city's own paperwork, not the county's uniform form.
const CITY_APPLICATION = /right-of-way|engineering|dock|tree|roof(ing|ers)? (permit )?application|fire review|extension|owner[-/]builder|addendum|cover sheet|checklist|jurat|packet/;

/** Checklist item → { url, label }, or null when there's no exact place to send someone. */
export function documentLink(documentName, city = "", today = new Date()) {
  const name = String(documentName || "").toLowerCase();
  if (!name) return null;

  if (city === "Weston") {
    const own = WESTON_FORMS.find(([pattern]) => pattern.test(name));
    if (own) return own[1];
  }
  if (/retrofit window (&|and) door schedule/.test(name)) return WINDOW_DOOR;
  if (/a\/c changeout (data )?form/.test(name)) return AC_CHANGEOUT;
  if (/water heater replacement (data )?form/.test(name)) return WATER_HEATER;
  if (/special inspector form/.test(name)) return INSPECTOR;
  if (/notice of commencement/.test(name)) return COMMENCEMENT;
  if (/uniform roof permit application|section 1525/.test(name)) return today >= NINTH_EDITION ? ROOF_9TH : ROOF_8TH;
  if (/contractor license/.test(name)) return STATE_LICENSE;
  if (/product approval/.test(name)) return FL_APPROVALS;
  if (/notice of acceptance|\bnoas?\b/.test(name)) return MIAMI_DADE;
  if (/uniform (building )?permit application|\bbcubpa\b/.test(name)) return APPLICATION;
  if (/permit applications?\b/.test(name) && !CITY_APPLICATION.test(name)) return APPLICATION;
  return null;
}
