#!/usr/bin/env python3
"""
Permit pull from Tyler EnerGov (Civic Access / Self Service) portals.

Calls the same public JSON search the city's portal uses: no login, no API key.
Cities: Sunrise, Oakland Park. Other EnerGov cities in Broward (Hallandale
Beach, Pembroke Pines) need an entry in CITIES (tenant details come from
<base>/api/tenants/gettenantslist) and a permit records table.

Modes
  weekly    Every permit applied for, issued, finaled or expiring in the window
            (default: last 8 days). Searching all four dates catches older
            permits whose status changed this week, not just new applications.
  backfill  Every permit applied for between --since and --until, one month at
            a time (halving the window if a month hits EnerGov's 10,000 cap).

Output
  --out FILE.csv / --json FILE.json   write the rows locally
  --load                              upsert into Supabase (load_energov_permits
                                      RPC) and log the run (log_permit_pull).
                                      Needs SUPABASE_URL and
                                      SUPABASE_SERVICE_ROLE_KEY in the environment.

Examples
  python3 energov_pull.py --city Sunrise --out sunrise.csv
  python3 energov_pull.py --city Sunrise --days 8 --load
  python3 energov_pull.py --city Sunrise --mode backfill --since 2019-05-13 --load

Needs Python 3.10+ and `requests`.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone

import requests

CITIES = {
    "Sunrise": {
        "base": "https://energov.sunrisefl.gov/EnerGov_Prod/selfservice",
        "tenant_id": "1",
        "tenant_name": "SunriseFL Prod",
        # The portal says records before this date may not be up to date.
        "history_note": "Records before 2019-05-13 may not be updated in the portal.",
    },
    "Oakland Park": {
        # Tyler-hosted. Tenant details from <base>/api/tenants/gettenantslist.
        # BLOCKED (Dec 16, 2026): tylerhost.net answers 403 to this script's
        # User-Agent, so pulls fail. Not worked around on purpose; get data via
        # a public records request or ask the city/Tyler to allow the client.
        "base": "https://oaklandparkfl-energovweb.tylerhost.net/apps/selfservice",
        "tenant_id": "1",
        "tenant_name": "EnerGovProd",
        "tenant_url": "home",
    },
}

PAGE_SIZE = 100
SEARCH_CAP = 10_000
PAUSE_SECONDS = 1.0
LOAD_BATCH = 500
USER_AGENT = "OpenPermit-DataRefresh/1.0 (+https://dapahq.com)"

# EnerGov wants every criteria block present, even if empty (500 otherwise).
OTHER_CRITERIA = [
    "PlanCriteria", "InspectionCriteria", "CodeCaseCriteria", "RequestCriteria",
    "BusinessLicenseCriteria", "ProfessionalLicenseCriteria", "LicenseCriteria",
    "ProjectCriteria",
]

# Which EnerGov date field each weekly search filters on.
DATE_FIELDS = {"apply": "ApplyDate", "issue": "IssueDate", "final": "FinalDate", "expire": "ExpireDate"}

FIELDS = [
    "record_id", "case_id", "record_name", "permit_type", "work_class", "permit_status",
    "open_date", "issue_date", "expiration_date", "final_date", "description",
    "address_raw", "street_number", "pre_direction", "street_name", "street_type",
    "post_direction", "unit", "zip", "parcel_raw",
]


# --- EnerGov search -----------------------------------------------------------------

def utc_midnight(d: date | None) -> str | None:
    """Eastern midnight as the portal sends it (05:00Z). During EDT the window
    starts an hour early, which only adds overlap, never a gap."""
    if d is None:
        return None
    return datetime(d.year, d.month, d.day, 5, 0, tzinfo=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def build_body(date_field: str, since: date, until: date | None, page: int) -> dict:
    permit = {
        "PermitNumber": None, "PermitTypeId": "none", "PermitWorkclassId": None,
        "PermitStatusId": "none", "ProjectName": None,
        "IssueDateFrom": None, "IssueDateTo": None,
        "Address": None, "Description": None,
        "ExpireDateFrom": None, "ExpireDateTo": None,
        "FinalDateFrom": None, "FinalDateTo": None,
        "ApplyDateFrom": None, "ApplyDateTo": None,
        "SearchMainAddress": False, "ContactId": None, "TypeId": None,
        "WorkClassIds": None, "ParcelNumber": None, "ExcludeCases": None,
        "EnableDescriptionSearch": False,
        "PageNumber": page, "PageSize": PAGE_SIZE,
        "SortBy": "PermitNumber.keyword", "SortAscending": True,
    }
    permit[f"{date_field}From"] = utc_midnight(since)
    permit[f"{date_field}To"] = utc_midnight(until)
    body = {
        "Keyword": "", "ExactMatch": True,
        "SearchModule": 2, "FilterModule": 2,   # 2 = Permits
        "SearchMainAddress": False,
        "PageNumber": page, "PageSize": PAGE_SIZE,
        "SortBy": "PermitNumber.keyword", "SortAscending": True,
        "PermitCriteria": permit,
    }
    for key in OTHER_CRITERIA:
        body[key] = {}
    return body


class EnerGov:
    def __init__(self, city: str):
        cfg = CITIES[city]
        self.city = city
        self.url = f"{cfg['base']}/api/energov/search/search"
        self.headers = {
            "Content-Type": "application/json;charset=UTF-8",
            "Accept": "application/json",
            # EnerGov answers 403 without the tenant headers.
            "tenantId": cfg["tenant_id"],
            "tenantName": cfg["tenant_name"],
            # Usually the tenant name; Tyler-hosted portals use their own key.
            "Tyler-TenantUrl": cfg.get("tenant_url", cfg["tenant_name"]),
            "Tyler-Tenant-Culture": "en-US",
            "User-Agent": USER_AGENT,
        }
        self.session = requests.Session()

    def page(self, date_field, since, until, page) -> dict:
        body = json.dumps(build_body(date_field, since, until, page))
        for attempt in range(4):
            try:
                resp = self.session.post(self.url, headers=self.headers, data=body, timeout=90)
            except requests.RequestException:
                if attempt == 3:
                    raise
                time.sleep(5 * (attempt + 1))
                continue
            if resp.status_code == 200:
                data = resp.json()
                if not data.get("Success", True):
                    raise RuntimeError(f"Search failed: {data.get('ErrorMessage')}")
                return data["Result"]
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(5 * (attempt + 1))
                continue
            resp.raise_for_status()
        raise RuntimeError("unreachable")

    def search(self, date_field, since, until) -> tuple[list[dict], int]:
        """All results for one date window. Returns (records, total_found)."""
        first = self.page(date_field, since, until, 1)
        total = first.get("PermitsFound") or first.get("TotalFound") or 0
        pages = first.get("TotalPages") or 1
        results = list(first.get("EntityResults") or [])
        for p in range(2, pages + 1):
            time.sleep(PAUSE_SECONDS)
            results.extend(self.page(date_field, since, until, p).get("EntityResults") or [])
        return results, total


# --- Rows -----------------------------------------------------------------------------

def day_only(value) -> str:
    return value[:10] if value else ""


def to_row(rec: dict) -> dict:
    addr = rec.get("Address") or {}
    return {
        "record_id": (rec.get("CaseNumber") or "").strip(),
        "case_id": rec.get("CaseId") or "",
        "record_name": rec.get("ProjectName") or "",
        "permit_type": rec.get("CaseType") or "",
        "work_class": rec.get("CaseWorkclass") or "",
        "permit_status": rec.get("CaseStatus") or "",
        "open_date": day_only(rec.get("ApplyDate")),
        "issue_date": day_only(rec.get("IssueDate")),
        "expiration_date": day_only(rec.get("ExpireDate")),
        "final_date": day_only(rec.get("FinalDate")),
        "description": (rec.get("Description") or "").strip(),
        "address_raw": addr.get("FullAddress") or rec.get("AddressDisplay") or "",
        "street_number": addr.get("AddressLine1") or "",
        "pre_direction": addr.get("PreDirection") or "",
        "street_name": addr.get("AddressLine2") or "",
        "street_type": addr.get("StreetTypeName") or "",
        "post_direction": addr.get("PostDirection") or "",
        "unit": addr.get("UnitOrSuite") or "",
        "zip": addr.get("PostalCode") or "",
        "parcel_raw": (rec.get("MainParcel") or "").strip(),
    }


def collect(records, rows_by_id: dict):
    for rec in records:
        row = to_row(rec)
        if row["record_id"]:
            rows_by_id[row["record_id"]] = row


# --- Pull modes ---------------------------------------------------------------------------

def pull_weekly(eg: EnerGov, since: date, until: date | None) -> dict:
    rows: dict[str, dict] = {}
    # Always close the window: an open-ended expire search returns every
    # permit that expires at any point in the future.
    until = until or date.today() + timedelta(days=1)
    for label, field in DATE_FIELDS.items():
        recs, total = eg.search(field, since, until)
        if total >= SEARCH_CAP:
            raise RuntimeError(f"{label} search hit the {SEARCH_CAP} cap; shorten the window")
        log(f"{eg.city}: {total} permits by {label} date {since}..{until}")
        collect(recs, rows)
        time.sleep(PAUSE_SECONDS)
    return rows


def month_windows(since: date, until: date):
    start = since
    while start < until:
        nxt = date(start.year + (start.month == 12), start.month % 12 + 1, 1)
        yield start, min(nxt, until)
        start = nxt


def pull_backfill(eg: EnerGov, since: date, until: date) -> dict:
    rows: dict[str, dict] = {}
    windows = list(month_windows(since, until))
    while windows:
        a, b = windows.pop(0)
        recs, total = eg.search("ApplyDate", a, b)
        if total >= SEARCH_CAP and (b - a).days > 1:
            mid = a + (b - a) / 2
            windows[:0] = [(a, mid), (mid, b)]
            log(f"{eg.city}: {a}..{b} hit the cap, splitting")
            continue
        if total >= SEARCH_CAP:
            log(f"WARNING {eg.city}: {a}..{b} still hits the {SEARCH_CAP} cap; some permits are missing")
        log(f"{eg.city}: {total} permits applied {a}..{b}")
        collect(recs, rows)
        time.sleep(PAUSE_SECONDS)
    return rows


# --- Supabase --------------------------------------------------------------------------------

class Supabase:
    def __init__(self):
        self.url = os.environ.get("SUPABASE_URL", "").rstrip("/")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        if not self.url or not key:
            sys.exit("--load needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment")
        self.headers = {"apikey": key, "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json"}

    def rpc(self, fn: str, args: dict):
        for attempt in range(3):
            resp = requests.post(f"{self.url}/rest/v1/rpc/{fn}", headers=self.headers,
                                 data=json.dumps(args), timeout=300)
            if resp.status_code < 300:
                return resp.json()
            if resp.status_code >= 500 and attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"{fn} failed ({resp.status_code}): {resp.text[:500]}")


def load(city: str, rows: list[dict], source: str, mode: str, since: date, until: date | None):
    sb = Supabase()
    today = date.today().isoformat()
    totals = {"inserted": 0, "changed": 0, "unchanged": 0, "status_changes": 0}
    matches: dict[str, int] = {}
    error = None
    try:
        for i in range(0, len(rows), LOAD_BATCH):
            res = sb.rpc("load_energov_permits", {
                "p_city": city, "p_rows": rows[i:i + LOAD_BATCH],
                "p_source": source, "p_data_as_of": today,
            })
            for k in totals:
                totals[k] += res.get(k) or 0
            for k, v in (res.get("match_types") or {}).items():
                matches[k] = matches.get(k, 0) + v
    except Exception as exc:  # log the failed run, then re-raise
        error = str(exc)[:1000]
    logged = sb.rpc("log_permit_pull", {
        "p_city": city, "p_source": source, "p_mode": mode, "p_data_as_of": today,
        "p_window_from": since.isoformat(), "p_window_to": (until or date.today()).isoformat(),
        "p_rows_in_file": len(rows), "p_rows_new": totals["inserted"],
        "p_rows_changed": totals["changed"], "p_status_changes": totals["status_changes"],
        "p_error": error,
    })
    if error:
        raise RuntimeError(f"Load failed (logged): {error}")
    log(f"Loaded {len(rows)} rows: {totals}; matches {matches}; "
        f"{city} now has {logged.get('permit_record_count')} permits")


# --- CLI -------------------------------------------------------------------------------------

def log(msg: str):
    print(msg, file=sys.stderr, flush=True)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--city", default="Sunrise", choices=sorted(CITIES))
    ap.add_argument("--mode", default="weekly", choices=["weekly", "backfill"])
    ap.add_argument("--days", type=int, default=8, help="weekly: look back this many days (default 8, one day of overlap)")
    ap.add_argument("--since", help="start date YYYY-MM-DD (overrides --days; required for backfill)")
    ap.add_argument("--until", help="end date YYYY-MM-DD (default: today)")
    ap.add_argument("--out", help="write rows to this CSV")
    ap.add_argument("--json", help="write rows to this JSON file")
    ap.add_argument("--load", action="store_true", help="upsert into Supabase and log the run")
    args = ap.parse_args(argv)

    today = date.today()
    until = date.fromisoformat(args.until) if args.until else None
    if args.mode == "backfill":
        if not args.since:
            ap.error("backfill needs --since")
        since = date.fromisoformat(args.since)
    else:
        since = date.fromisoformat(args.since) if args.since else today - timedelta(days=args.days)

    eg = EnerGov(args.city)
    if args.mode == "weekly":
        by_id = pull_weekly(eg, since, until)
    else:
        by_id = pull_backfill(eg, since, until or today + timedelta(days=1))
    rows = sorted(by_id.values(), key=lambda r: r["record_id"])

    with_parcel = sum(1 for r in rows if r["parcel_raw"])
    log(f"{args.city}: {len(rows)} unique permits ({with_parcel} with a parcel)")

    if args.out:
        with open(args.out, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS)
            w.writeheader()
            w.writerows(rows)
    if args.json:
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump(rows, f, indent=2)
    if args.load:
        source = f"{args.city} EnerGov Self Service"
        load(args.city, rows, source, args.mode, since, until)


if __name__ == "__main__":
    main()
