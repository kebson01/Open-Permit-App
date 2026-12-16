# Permit pulls

Weekly refresh of city permit records from public portals into Supabase.

## EnerGov cities (`energov_pull.py`)

Tyler EnerGov "Civic Access" portals expose a public JSON search. The script
calls it the same way the portal does (no login), then upserts the rows with
`load_energov_permits()` and records the run with `log_permit_pull()`
(migration `supabase/migrations/20261216000000_energov_permit_pulls.sql`).

| City | Status |
|---|---|
| Sunrise | Working. ~950 permits/week, ~98% carry a Broward folio. |
| Hallandale Beach, Oakland Park, Pembroke Pines | Same system. Add the tenant headers to `CITIES` (check the portal's network calls) and create `<city>_permit_records` with the same columns as `sunrise_permit_records`. |

```bash
pip install requests
python3 scripts/permit_pull/energov_pull.py --city Sunrise --out sunrise.csv           # look only
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 scripts/permit_pull/energov_pull.py --city Sunrise --load
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 scripts/permit_pull/energov_pull.py --city Sunrise --mode backfill --since 2019-05-13 --load
python3 -m unittest scripts/permit_pull/test_energov_pull.py
```

**Weekly mode** searches four date fields (applied, issued, finaled, expiring)
over the last 8 days, so permits applied for years ago still get their new
status when they're issued or finaled.

**Backfill mode** walks applied-date windows a month at a time and halves a
window that reaches EnerGov's 10,000-result cap.

## How rows are matched to a property

`load_energov_permits()` sets `PARCEL_NBR`, `MATCH_TYPE` and `MATCH_CONFIDENCE`:

1. `parcel` (high): the city's parcel is a folio in `broward_properties`.
2. `unit` (high): street address + unit match exactly one folio in that city.
3. `exact` (high): street address matches exactly one folio in that city.
4. `building` (low): the address has several folios (condos); no folio is set,
   and the property report asks the user ("permits to confirm").
5. `parcel_unlisted` (medium): the city gave a parcel the county table doesn't have.
6. `none`: nothing matched; candidates for the review queue.

User confirmations (`permit_location_verifications`) are kept separately and
are not overwritten by pulls.

## What a run writes

- `<city>_permit_records`: upsert by `RECORD_ID`; unchanged rows are not touched.
- `permit_status_logs`: one row per permit whose normalized status changed
  (`is_system_generated = true`), for "status changed" alerts later.
- `data_refresh_log`: one row per run, with `city_name`, window, counts and `error`.
- `city_data_coverage` / `city_permit_data_status`: record count and "last updated".

## Schedule

`.github/workflows/permit-pull-weekly.yml` runs Mondays 07:17 UTC. It needs the
repo secret `SUPABASE_SERVICE_ROLE_KEY`, and optionally the repo variable
`SUPABASE_URL` (defaults to production). It can also be started by hand
(Actions → Weekly permit pull → Run workflow) for a backfill.
