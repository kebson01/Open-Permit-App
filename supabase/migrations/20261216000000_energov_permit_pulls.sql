-- Weekly permit pulls from Tyler EnerGov (Civic Access) portals.
-- First city: Sunrise. Hallandale Beach, Oakland Park and Pembroke Pines use
-- the same system and can reuse load_energov_permits() with their own table.
--
-- Pieces:
--   * sunrise_permit_records   rebuilt in the same column shape as
--                              weston_/fort_lauderdale_permit_records, so
--                              get_property_report() reads it unchanged
--                              (it looks for "RECORD_ID", "PARCEL_NBR",
--                              "ADDRESS_STREET", "STATUS_NORMALIZED").
--   * normalize_energov_status raw EnerGov status -> Completed / Active /
--                              In Review / Expired / Cancelled / Denied / Unknown.
--   * load_energov_permits     upsert one batch of rows from the pull script,
--                              match each to a folio, log status changes.
--   * log_permit_pull          one data_refresh_log row per run; refreshes
--                              city_data_coverage / city_permit_data_status.
--
-- Both functions are service-role only; the pull script calls them through
-- PostgREST RPC with the service-role key (GitHub Actions secret).

-- 1. Permit table --------------------------------------------------------------

-- The old sunrise_permit_records (lowercase columns) was never loaded and
-- get_property_report() could not read it. Refuse to drop it if it has data.
do $$
begin
  if to_regclass('public.sunrise_permit_records') is not null then
    if exists (select 1 from public.sunrise_permit_records limit 1) then
      raise exception 'sunrise_permit_records has rows; migrate them by hand before rebuilding';
    end if;
    drop table public.sunrise_permit_records;
  end if;
end $$;

create table public.sunrise_permit_records (
  id                 bigint generated always as identity primary key,
  "RECORD_ID"        text not null unique,      -- EnerGov CaseNumber, e.g. BA-002540-2027
  "CASE_ID"          text,                      -- EnerGov CaseId (GUID), for the detail page link
  "RECORD_NAME"      text,                      -- ProjectName
  "RECORD_MODULE"    text not null default 'Permit',
  "PERMIT_TYPE"      text,                      -- CaseType
  "WORK_CLASS"       text,                      -- CaseWorkclass
  "PERMIT_STATUS"    text,                      -- CaseStatus as the city shows it
  "STATUS_NORMALIZED" text,
  "OPEN_DATE"        date,                      -- ApplyDate
  "ISSUE_DATE"       date,
  "EXPIRATION_DATE"  date,
  "FINAL_DATE"       date,
  "DESCRIPTION"      text,
  "ADDRESS_RAW"      text,
  "ADDRESS_STREET"   text,                      -- "2606 NW 104 AVE", same form as broward_properties.full_address
  "ADDRESS_UNIT"     text,
  "ADDRESS_ZIP"      text,
  "PARCEL_RAW"       text,                      -- MainParcel exactly as the city sent it
  "PARCEL_NBR"       text,                      -- matched folio (null when unmatched / building-level)
  "MATCH_TYPE"       text,                      -- parcel | parcel_unlisted | unit | exact | building | none
  "MATCH_CONFIDENCE" text,                      -- high | medium | low | none
  "HAS_OPEN_CODE_CASE" text,
  "SOURCE"           text,
  "DATA_AS_OF"       date,                      -- date of the pull that last changed this row
  "FIRST_SEEN_AT"    timestamptz not null default now(),
  "LOADED_AT"        timestamptz not null default now()
);

create index sunrise_permit_records_parcel_idx on public.sunrise_permit_records ("PARCEL_NBR");
create index sunrise_permit_records_street_idx on public.sunrise_permit_records ("ADDRESS_STREET");
create index sunrise_permit_records_status_idx on public.sunrise_permit_records ("STATUS_NORMALIZED");

alter table public.sunrise_permit_records enable row level security;
create policy public_read on public.sunrise_permit_records
  for select to anon, authenticated using (true);

comment on table public.sunrise_permit_records is
  'Sunrise (EnerGov) permits, pulled weekly by scripts/permit_pull/energov_pull.py. '
  'PARCEL_NBR comes from the city''s MainParcel when it is in broward_properties, else from an address match.';

-- 2. Run log columns ------------------------------------------------------------

alter table public.data_refresh_log
  add column if not exists city_name      text,
  add column if not exists window_from    date,
  add column if not exists window_to      date,
  add column if not exists status_changes integer,
  add column if not exists error          text;

-- 3. Status normalization ---------------------------------------------------------

-- Status rules are still provisional (handoff section 7.1): this follows the
-- city's own status and only uses FINAL_DATE as a "completed" signal. It does
-- not yet mark permits Expired by date.
create or replace function public.normalize_energov_status(p_status text, p_final_date date default null)
returns text
language sql
immutable
set search_path to ''
as $$
  select case
    when p_status is null or btrim(p_status) = '' then
      case when p_final_date is not null then 'Completed' else 'Unknown' end
    when lower(btrim(p_status)) similar to '(void|voided|withdrawn|cancel|abandon)%' then 'Cancelled'
    when lower(btrim(p_status)) similar to '(denied|rejected|disapproved)%' then 'Denied'
    -- A temporary CO means work is still open.
    when lower(btrim(p_status)) like '%temporary%' then 'Active'
    when p_final_date is not null then 'Completed'
    when lower(btrim(p_status)) similar to '(closed|finaled|final|complete|completed|co issued|certificate of%)%' then 'Completed'
    when lower(btrim(p_status)) like 'expired%' then 'Expired'
    when lower(btrim(p_status)) similar to '(issued|active|approved|reinstated|renewed|extended|inspection|pending inspection|partial inspection)%' then 'Active'
    when lower(btrim(p_status)) similar to '(submitted|in review|review|to be issued|pending|awaiting|on hold|hold|corrections|resubmitted|incomplete|applied)%' then 'In Review'
    else 'Unknown'
  end
$$;

-- 4. Loader --------------------------------------------------------------------------

-- p_rows: JSON array of objects with these keys (strings, '' or null allowed):
--   record_id, case_id, record_name, permit_type, work_class, permit_status,
--   open_date, issue_date, expiration_date, final_date (YYYY-MM-DD),
--   description, address_raw, street_number, pre_direction, street_name,
--   street_type, post_direction, unit, zip, parcel_raw
-- Returns {"received", "inserted", "changed", "unchanged", "status_changes", "match_types"}.
create or replace function public.load_energov_permits(
  p_city text,
  p_rows jsonb,
  p_source text default 'EnerGov Self Service search',
  p_data_as_of date default current_date
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tbl      text;
  v_situs    text;
  v_received int;
  v_inserted int;
  v_changed  int;
  v_logged   int;
  v_matches  jsonb;
begin
  select c.permit_records_table_name, c.situs_city_code into v_tbl, v_situs
    from cities c where c.name = p_city limit 1;
  if v_tbl is null or to_regclass(format('public.%I', v_tbl)) is null then
    raise exception 'No permit records table for city %', p_city;
  end if;

  drop table if exists _energov_in;
  create temp table _energov_in on commit drop as
  select distinct on (btrim(r.record_id))
    btrim(r.record_id)                              as record_id,
    nullif(btrim(r.case_id), '')                    as case_id,
    nullif(btrim(r.record_name), '')                as record_name,
    nullif(btrim(r.permit_type), '')                as permit_type,
    nullif(btrim(r.work_class), '')                 as work_class,
    nullif(btrim(r.permit_status), '')              as permit_status,
    nullif(btrim(r.open_date), '')::date            as open_date,
    nullif(btrim(r.issue_date), '')::date           as issue_date,
    nullif(btrim(r.expiration_date), '')::date      as expiration_date,
    nullif(btrim(r.final_date), '')::date           as final_date,
    nullif(btrim(r.description), '')                as description,
    nullif(btrim(r.address_raw), '')                as address_raw,
    nullif(upper(regexp_replace(btrim(concat_ws(' ',
      nullif(btrim(r.street_number), ''), nullif(btrim(r.pre_direction), ''),
      nullif(btrim(r.street_name), ''),   nullif(btrim(r.street_type), ''),
      nullif(btrim(r.post_direction), ''))), '\s+', ' ', 'g')), '') as address_street,
    nullif(upper(btrim(r.unit)), '')                as address_unit,
    nullif(left(btrim(r.zip), 5), '')               as address_zip,
    nullif(btrim(r.parcel_raw), '')                 as parcel_raw,
    nullif(upper(regexp_replace(coalesce(r.parcel_raw, ''), '[^0-9A-Za-z]', '', 'g')), '') as parcel_clean,
    null::text as parcel_nbr,
    'none'::text as match_type,
    'none'::text as match_confidence
  from jsonb_to_recordset(p_rows) as r(
    record_id text, case_id text, record_name text, permit_type text, work_class text,
    permit_status text, open_date text, issue_date text, expiration_date text, final_date text,
    description text, address_raw text, street_number text, pre_direction text, street_name text,
    street_type text, post_direction text, unit text, zip text, parcel_raw text)
  where coalesce(btrim(r.record_id), '') <> ''
  order by btrim(r.record_id);

  get diagnostics v_received = row_count;

  -- a) the city's parcel, when it is a real Broward folio
  update _energov_in i
     set parcel_nbr = bp."FOLIO_NUMBER", match_type = 'parcel', match_confidence = 'high'
    from broward_properties bp
   where i.parcel_clean is not null and bp."FOLIO_NUMBER" = i.parcel_clean;

  -- b) address + unit -> exactly one folio in this city
  update _energov_in i
     set parcel_nbr = m.folio, match_type = 'unit', match_confidence = 'high'
    from (select upper(btrim(full_address)) street,
                 upper(regexp_replace(btrim(coalesce("SITUS_UNIT_NUMBER", '')), '^(UNIT|APT|STE|SUITE|#)\s*', '')) unit,
                 min("FOLIO_NUMBER") folio
            from broward_properties
           where "SITUS_CITY" = v_situs and coalesce(btrim("SITUS_UNIT_NUMBER"), '') <> ''
           group by 1, 2 having count(*) = 1) m
   where i.match_type = 'none' and i.address_unit is not null
     and m.street = i.address_street
     and m.unit = regexp_replace(i.address_unit, '^(UNIT|APT|STE|SUITE|#)\s*', '');

  -- c) address -> exactly one folio in this city
  update _energov_in i
     set parcel_nbr = m.folio, match_type = 'exact', match_confidence = 'high'
    from (select upper(btrim(full_address)) street, min("FOLIO_NUMBER") folio
            from broward_properties
           where "SITUS_CITY" = v_situs and coalesce(full_address, '') <> ''
           group by 1 having count(*) = 1) m
   where i.match_type = 'none' and i.address_street is not null and m.street = i.address_street;

  -- d) address -> several folios (condos): building-level, the report asks the user
  update _energov_in i
     set match_type = 'building', match_confidence = 'low'
   where i.match_type = 'none' and i.address_street is not null
     and exists (select 1 from broward_properties bp
                  where bp."SITUS_CITY" = v_situs and upper(btrim(bp.full_address)) = i.address_street);

  -- e) the city gave a parcel we don't have (new split, typo): keep it, medium confidence
  update _energov_in i
     set parcel_nbr = i.parcel_clean, match_type = 'parcel_unlisted', match_confidence = 'medium'
   where i.match_type = 'none' and i.parcel_clean is not null;

  select coalesce(jsonb_object_agg(match_type, n), '{}'::jsonb) into v_matches
    from (select match_type, count(*) n from _energov_in group by 1) s;

  -- Upsert. Rows whose data did not change are left alone, so DATA_AS_OF
  -- means "last changed in the pull of". Status changes go to permit_status_logs.
  execute format($q$
    with prev as (
      select t."RECORD_ID", t."STATUS_NORMALIZED", t."PERMIT_STATUS"
        from public.%1$I t join _energov_in i on i.record_id = t."RECORD_ID"
    ),
    up as (
      insert into public.%1$I as t (
        "RECORD_ID", "CASE_ID", "RECORD_NAME", "PERMIT_TYPE", "WORK_CLASS", "PERMIT_STATUS",
        "STATUS_NORMALIZED", "OPEN_DATE", "ISSUE_DATE", "EXPIRATION_DATE", "FINAL_DATE",
        "DESCRIPTION", "ADDRESS_RAW", "ADDRESS_STREET", "ADDRESS_UNIT", "ADDRESS_ZIP",
        "PARCEL_RAW", "PARCEL_NBR", "MATCH_TYPE", "MATCH_CONFIDENCE", "SOURCE", "DATA_AS_OF", "LOADED_AT")
      select i.record_id, i.case_id, i.record_name, i.permit_type, i.work_class, i.permit_status,
             public.normalize_energov_status(i.permit_status, i.final_date),
             i.open_date, i.issue_date, i.expiration_date, i.final_date,
             i.description, i.address_raw, i.address_street, i.address_unit, i.address_zip,
             i.parcel_raw, i.parcel_nbr, i.match_type, i.match_confidence, $1, $2, now()
        from _energov_in i
      on conflict ("RECORD_ID") do update set
        "CASE_ID" = excluded."CASE_ID", "RECORD_NAME" = excluded."RECORD_NAME",
        "PERMIT_TYPE" = excluded."PERMIT_TYPE", "WORK_CLASS" = excluded."WORK_CLASS",
        "PERMIT_STATUS" = excluded."PERMIT_STATUS", "STATUS_NORMALIZED" = excluded."STATUS_NORMALIZED",
        "OPEN_DATE" = excluded."OPEN_DATE", "ISSUE_DATE" = excluded."ISSUE_DATE",
        "EXPIRATION_DATE" = excluded."EXPIRATION_DATE", "FINAL_DATE" = excluded."FINAL_DATE",
        "DESCRIPTION" = excluded."DESCRIPTION", "ADDRESS_RAW" = excluded."ADDRESS_RAW",
        "ADDRESS_STREET" = excluded."ADDRESS_STREET", "ADDRESS_UNIT" = excluded."ADDRESS_UNIT",
        "ADDRESS_ZIP" = excluded."ADDRESS_ZIP", "PARCEL_RAW" = excluded."PARCEL_RAW",
        "PARCEL_NBR" = excluded."PARCEL_NBR", "MATCH_TYPE" = excluded."MATCH_TYPE",
        "MATCH_CONFIDENCE" = excluded."MATCH_CONFIDENCE", "SOURCE" = excluded."SOURCE",
        "DATA_AS_OF" = excluded."DATA_AS_OF", "LOADED_AT" = now()
      where (t."CASE_ID", t."RECORD_NAME", t."PERMIT_TYPE", t."WORK_CLASS", t."PERMIT_STATUS",
             t."STATUS_NORMALIZED", t."OPEN_DATE", t."ISSUE_DATE", t."EXPIRATION_DATE", t."FINAL_DATE",
             t."DESCRIPTION", t."ADDRESS_RAW", t."ADDRESS_STREET", t."ADDRESS_UNIT", t."ADDRESS_ZIP",
             t."PARCEL_RAW", t."PARCEL_NBR", t."MATCH_TYPE", t."MATCH_CONFIDENCE")
        is distinct from
            (excluded."CASE_ID", excluded."RECORD_NAME", excluded."PERMIT_TYPE", excluded."WORK_CLASS",
             excluded."PERMIT_STATUS", excluded."STATUS_NORMALIZED", excluded."OPEN_DATE",
             excluded."ISSUE_DATE", excluded."EXPIRATION_DATE", excluded."FINAL_DATE",
             excluded."DESCRIPTION", excluded."ADDRESS_RAW", excluded."ADDRESS_STREET",
             excluded."ADDRESS_UNIT", excluded."ADDRESS_ZIP", excluded."PARCEL_RAW",
             excluded."PARCEL_NBR", excluded."MATCH_TYPE", excluded."MATCH_CONFIDENCE")
      returning t."RECORD_ID", t."PARCEL_NBR", t."STATUS_NORMALIZED", t."PERMIT_STATUS", (t.xmax = 0) as inserted
    ),
    logged as (
      insert into public.permit_status_logs
        (permit_number, folio_number, city_name, previous_status, new_status,
         changed_by_email, changed_by_name, changed_by_role, change_date, reason, notes, is_system_generated)
      select up."RECORD_ID", up."PARCEL_NBR", $3, prev."STATUS_NORMALIZED", up."STATUS_NORMALIZED",
             'system:data-refresh', 'Open Permit data refresh', 'system', $2, 'City status changed',
             concat(prev."PERMIT_STATUS", ' -> ', up."PERMIT_STATUS"), true
        from up join prev on prev."RECORD_ID" = up."RECORD_ID"
       where not up.inserted
         and prev."STATUS_NORMALIZED" is distinct from up."STATUS_NORMALIZED"
      returning 1
    )
    select count(*) filter (where inserted), count(*) filter (where not inserted),
           (select count(*) from logged)
      from up
  $q$, v_tbl)
  into v_inserted, v_changed, v_logged
  using p_source, p_data_as_of, p_city;

  return jsonb_build_object(
    'received', v_received, 'inserted', v_inserted, 'changed', v_changed,
    'unchanged', v_received - v_inserted - v_changed,
    'status_changes', v_logged, 'match_types', v_matches);
end;
$$;

-- 5. Run log ---------------------------------------------------------------------------

create or replace function public.log_permit_pull(
  p_city text,
  p_source text,
  p_mode text,
  p_data_as_of date,
  p_window_from date,
  p_window_to date,
  p_rows_in_file integer,
  p_rows_new integer,
  p_rows_changed integer,
  p_status_changes integer,
  p_error text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tbl   text;
  v_count integer := 0;
  v_id    uuid;
begin
  insert into data_refresh_log (source, mode, data_as_of, rows_in_file, rows_new, rows_changed,
                                rows_flagged_inactive, run_at, city_name, window_from, window_to,
                                status_changes, error)
  values (p_source, p_mode, p_data_as_of, p_rows_in_file, p_rows_new, p_rows_changed,
          0, now(), p_city, p_window_from, p_window_to, p_status_changes, p_error)
  returning id into v_id;

  if p_error is null then
    select permit_records_table_name into v_tbl from cities where name = p_city limit 1;
    if v_tbl is not null and to_regclass(format('public.%I', v_tbl)) is not null then
      execute format('select count(*) from public.%I', v_tbl) into v_count;
    end if;

    update city_data_coverage
       set has_permit_records = v_count > 0, permit_record_count = v_count,
           last_updated = p_data_as_of, data_source = p_source
     where city_name = p_city;

    update city_permit_data_status
       set has_permit_records = v_count > 0, record_count = v_count,
           last_updated_at = now(), data_source = p_source
     where city_name = p_city;
  end if;

  return jsonb_build_object('log_id', v_id, 'permit_record_count', v_count);
end;
$$;

-- 6. Only the service role (the pull job) may run the loaders -----------------------------

revoke all on function public.load_energov_permits(text, jsonb, text, date) from public, anon, authenticated;
revoke all on function public.log_permit_pull(text, text, text, date, date, date, integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.load_energov_permits(text, jsonb, text, date) to service_role;
grant execute on function public.log_permit_pull(text, text, text, date, date, date, integer, integer, integer, integer, text) to service_role;
