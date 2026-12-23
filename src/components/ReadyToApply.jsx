import { Phone, MapPin, Globe } from "lucide-react";
import { useCities } from "@/hooks/useCities";
import { C, F, T } from "@/lib/theme";

const CITY_APPLY_INFO = {
  "Weston": {
    portalUrl: "https://www.westonfl.org/Permits",
    address: "17200 Royal Palm Blvd, Weston, FL 33326",
    mapsUrl: "https://maps.google.com/?q=17200+Royal+Palm+Blvd,+Weston,+FL+33326",
    phone: "(954) 385-2600",
    phoneRaw: "9543852600",
    hours: "Mon–Fri, 8:00 AM – 4:30 PM",
  },
  "Coral Springs": {
    portalUrl: "https://www.coralsprings.gov/Government/Departments/Building/Online-Permitting-eTrakit/Apply-for-Online-Permit",
    address: "9500 West Sample Road, Coral Springs, FL 33065",
    mapsUrl: "https://maps.google.com/?q=9500+West+Sample+Road,+Coral+Springs,+FL+33065",
    phone: "(954) 344-1025",
    phoneRaw: "9543441025",
    hours: "Mon–Thu 7:30AM–5:00PM, Fri 7:30AM–2:30PM",
  },
  "Fort Lauderdale": {
    portalUrl: "https://lauderbuild.fortlauderdale.gov/",
    address: "700 NW 19th Avenue, Fort Lauderdale, FL 33311",
    mapsUrl: "https://maps.google.com/?q=700+NW+19th+Avenue,+Fort+Lauderdale,+FL+33311",
    phone: "(954) 828-6520",
    phoneRaw: "9548286520",
    hours: "Mon–Fri, 7:30AM–4:30PM",
    note: "All submissions must be made digitally through LauderBuild — no paper applications accepted.",
  },
  "Hollywood": {
    portalUrl: "https://aca-prod.accela.com/HOLLYWOOD/Default.aspx",
    address: "2600 Hollywood Blvd., Hollywood, FL 33020",
    mapsUrl: "https://maps.google.com/?q=2600+Hollywood+Blvd,+Hollywood,+FL+33020",
    phone: "(954) 921-3335",
    phoneRaw: "9549213335",
    hours: "Mon–Thu 7AM–6PM",
    note: "Express same-day permits available for select residential permits — submit Tuesday 6PM to Wednesday 9AM.",
  },
  "Cooper City": {
    portalUrl: "https://coopercity.gov/?SEC=AD7C348E-C110-425A-B91C-2CA5769BF937",
    address: "9090 SW 50th Place, Cooper City, FL 33328",
    mapsUrl: "https://maps.google.com/?q=9090+SW+50th+Place,+Cooper+City,+FL+33328",
    phone: "(954) 434-4300",
    phoneRaw: "9544344300",
    hours: "Mon–Fri, 8AM–5PM",
    note: "All applications must be notarized. Hold Harmless Agreement required for drainage easements.",
  },
};

/**
 * Where and how to actually file, for the city on screen.
 *
 * This used to read `CITY_APPLY_INFO[city] || CITY_APPLY_INFO["Weston"]`, so a
 * reader in any of the 26 cities not in that table was handed Weston's portal,
 * Weston's street address and Weston's phone number under their own city's
 * name — an answer confident enough to act on and wrong enough to waste a trip.
 *
 * Details now come from `cities`, which covers all 31. The hardcoded table is
 * kept only for the office hours it carries, which the table in the database
 * does not have; it is never a fallback for a different city's contact details.
 * Anything unknown is omitted rather than substituted.
 */
export default function ReadyToApply({ city }) {
  const { cities } = useCities();
  const row = city ? cities.find(c => c.name === city) : null;
  const extra = (city && CITY_APPLY_INFO[city]) || null;

  const portal  = row?.portal_url || extra?.portalUrl || "";
  const address = row?.building_department_address || extra?.address || "";
  const phone   = row?.building_department_phone || extra?.phone || "";
  const hours   = extra?.hours || "";
  const mapsUrl = address ? `https://maps.google.com/?q=${encodeURIComponent(address)}` : "";

  const rowCls = "flex items-center gap-2 w-full py-2 px-3 rounded-lg text-sm text-white no-underline bg-white/10 hover:bg-white/20 transition-colors";

  return (
    <div className="rounded-xl p-4 space-y-2" style={{ background: C.brand }}>
      <div>
        <p className="text-white" style={{ fontFamily: F.head, fontSize: T.body, fontWeight: 700 }}>
          Ready to apply?
        </p>
        <p className="mt-0.5" style={{ color: "rgba(255,255,255,0.75)", fontSize: T.caption }}>
          {portal || address || phone
            ? `Once you have your documents, here's how to submit to ${city}:`
            : `We don't have ${city || "this city"}'s filing details on file — contact their building department directly.`}
        </p>
      </div>

      {portal && (
        <a
          href={portal}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 w-full py-2 rounded-lg text-white no-underline transition-opacity hover:opacity-90"
          style={{ background: "rgba(255,255,255,0.18)", fontFamily: F.head, fontSize: T.small, fontWeight: 700 }}
        >
          <Globe className="w-4 h-4" aria-hidden="true" /> Apply online
        </a>
      )}

      {address && (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={rowCls}>
          <MapPin className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          <span>Visit in person — {address}</span>
        </a>
      )}

      {phone && (
        <a href={`tel:${phone.replace(/[^0-9]/g, "")}`} className={rowCls}>
          <Phone className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          <span>Call the building department — {phone}</span>
        </a>
      )}

      {hours && (
        <p className="text-center" style={{ color: "rgba(255,255,255,0.55)", fontSize: T.caption }}>
          Office hours: {hours}
        </p>
      )}
      {extra?.note && (
        <p className="text-center italic px-1" style={{ color: "rgba(255,255,255,0.65)", fontSize: T.caption }}>
          {extra.note}
        </p>
      )}
    </div>
  );
}
