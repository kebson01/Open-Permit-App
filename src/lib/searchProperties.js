import { supabase } from "@/lib/supabaseClient";
import { CITY_BY_CODE, parseAddress, pickMatches } from "@/lib/addressQuery";

const NOT_FOUND = 'No properties found. Try a different address, folio number, or owner name.';
const COLUMNS = 'FOLIO_NUMBER, full_address, NAME_LINE_1, SITUS_CITY, HOMESTEAD_FLAG, BLDG_TOT_SQ_FOOTAGE, BLDG_YEAR_BUILT, BEDS, BATHS, SITUS_ZIP_CODE';

/** Finds an address however its street words are written ("Avenue" or "Ave"). */
async function searchByAddress(query) {
  const address = parseAddress(query);
  if (!address) return [];
  for (const patterns of address.tries) {
    const { data } = await supabase
      .from('broward_properties')
      .select(COLUMNS)
      .or(patterns.map(p => `full_address.ilike."${p}"`).join(','))
      .limit(50);
    if (data?.length) return pickMatches(data, patterns, address.cityCode).slice(0, 25);
  }
  return [];
}

function normalizeProperty(p) {
  return {
    folio_number: p.FOLIO_NUMBER || p.folio_number,
    full_address: p.full_address,
    owner_name: p.NAME_LINE_1 || p.owner_name,
    city_name: CITY_BY_CODE[p.SITUS_CITY || p.city_name] || p.city_name || p.SITUS_CITY || '',
    homestead_flag: p.HOMESTEAD_FLAG || p.homestead_flag,
    total_sqft: p.BLDG_TOT_SQ_FOOTAGE || p.total_sqft,
    year_built: p.BLDG_YEAR_BUILT || p.year_built,
    beds: p.BEDS || p.beds,
    baths: p.BATHS || p.baths,
    zip_code: p.SITUS_ZIP_CODE || p.zip_code,
  };
}

export async function searchProperties(searchInput, setResults, setIsLoading, setErrorMsg) {
  const query = searchInput.trim();
  if (!query || query.length < 3) {
    setErrorMsg('Please enter at least 3 characters');
    return;
  }

  setIsLoading(true);
  setErrorMsg('');
  setResults([]);

  try {
    // An address, in any spelling. Folio numbers and names fall through.
    const matches = await searchByAddress(query);
    if (matches.length > 0) {
      setResults(matches.map(normalizeProperty));
      return;
    }

    // Each column on its own: the search_properties database function checks
    // all three at once, which is slow enough to hit the time limit.
    const pattern = `%${query}%`;
    const columns = /^[\d\s-]+$/.test(query)
      ? [['FOLIO_NUMBER', `%${query.replace(/\D/g, '')}%`], ['full_address', pattern]]
      : [['full_address', pattern], ['NAME_LINE_1', pattern]];
    const found = await Promise.all(columns.map(([column, like]) =>
      supabase.from('broward_properties').select(COLUMNS).ilike(column, like).limit(10)
    ));
    const combined = found.flatMap(r => r.data || []);
    if (combined.length === 0 && found.some(r => r.error)) throw found.find(r => r.error).error;

    const seen = new Set();
    const unique = combined.filter(p => {
      const key = p.FOLIO_NUMBER;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 10);

    const normalized = unique.map(normalizeProperty);

    if (normalized.length === 0) {
      setErrorMsg(NOT_FOUND);
      return;
    }

    setResults(normalized);
  } catch (err) {
    console.error('Property search error:', err);
    setErrorMsg('Search error: ' + (err.message || 'Please try again'));
  } finally {
    setIsLoading(false);
  }
}
