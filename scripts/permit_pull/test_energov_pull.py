"""Offline tests for energov_pull.py. Run: python3 -m unittest scripts/permit_pull/test_energov_pull.py"""

import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.dirname(__file__))
import energov_pull as ep  # noqa: E402

SAMPLE = {
    "CaseNumber": "BA-002540-2027",
    "CaseId": "a03d51c1-472b-42f7-94cd-70786ccf7d21",
    "CaseType": "(Building) New Construction, Alterations, & Additions ONLY",
    "CaseWorkclass": "New Construction / Addition / Alteration",
    "CaseStatus": "In Review",
    "ProjectName": "Electronic Plan Review",
    "Description": "  Interior alteration  ",
    "ApplyDate": "2026-12-10T00:00:00",
    "IssueDate": None,
    "ExpireDate": None,
    "FinalDate": None,
    "MainParcel": "494130KA0050",
    "AddressDisplay": "2606 NW 104 AVE",
    "Address": {
        "AddressLine1": "2606", "PreDirection": "NW", "AddressLine2": "104",
        "StreetTypeName": "AVE", "UnitOrSuite": "185-105", "PostalCode": "33322",
        "FullAddress": "2606 NW 104 AVE 494130KA0050 185-105 SUNRISE FL 33322",
    },
}


class RowTests(unittest.TestCase):
    def test_to_row(self):
        r = ep.to_row(SAMPLE)
        self.assertEqual(r["record_id"], "BA-002540-2027")
        self.assertEqual(r["parcel_raw"], "494130KA0050")
        self.assertEqual(r["open_date"], "2026-12-10")
        self.assertEqual(r["issue_date"], "")
        self.assertEqual(r["description"], "Interior alteration")
        self.assertEqual((r["street_number"], r["pre_direction"], r["street_name"], r["street_type"]),
                         ("2606", "NW", "104", "AVE"))
        self.assertEqual(set(r), set(ep.FIELDS))

    def test_collect_dedupes_last_wins(self):
        rows = {}
        later = dict(SAMPLE, CaseStatus="Issued")
        ep.collect([SAMPLE, later, dict(SAMPLE, CaseNumber="")], rows)
        self.assertEqual(list(rows), ["BA-002540-2027"])
        self.assertEqual(rows["BA-002540-2027"]["permit_status"], "Issued")


class BodyTests(unittest.TestCase):
    def test_body_sets_only_requested_date_field(self):
        b = ep.build_body("IssueDate", date(2026, 12, 8), date(2026, 12, 16), 2)
        pc = b["PermitCriteria"]
        self.assertEqual(pc["IssueDateFrom"], "2026-12-08T05:00:00.000Z")
        self.assertEqual(pc["IssueDateTo"], "2026-12-16T05:00:00.000Z")
        self.assertIsNone(pc["ApplyDateFrom"])
        self.assertEqual(pc["PageNumber"], 2)
        for key in ep.OTHER_CRITERIA:
            self.assertEqual(b[key], {})

    def test_month_windows(self):
        w = list(ep.month_windows(date(2026, 11, 15), date(2027, 1, 10)))
        self.assertEqual(w, [(date(2026, 11, 15), date(2026, 12, 1)),
                             (date(2026, 12, 1), date(2027, 1, 1)),
                             (date(2027, 1, 1), date(2027, 1, 10))])


class FakeEnerGov:
    city = "Test"

    def __init__(self, totals):
        self.totals = totals
        self.calls = []

    def search(self, field, a, b):
        self.calls.append((field, a, b))
        n = self.totals(a, b)
        recs = [dict(SAMPLE, CaseNumber=f"{a}-{i}") for i in range(min(n, 3))]
        return recs, n


class PullTests(unittest.TestCase):
    def setUp(self):
        ep.PAUSE_SECONDS = 0

    def test_weekly_closes_window_and_searches_all_dates(self):
        eg = FakeEnerGov(lambda a, b: 2)
        ep.pull_weekly(eg, date(2026, 12, 8), None)
        self.assertEqual([c[0] for c in eg.calls], list(ep.DATE_FIELDS.values()))
        self.assertTrue(all(c[2] is not None for c in eg.calls))

    def test_backfill_splits_capped_window(self):
        def totals(a, b):
            return ep.SEARCH_CAP if (b - a).days > 10 else 5
        eg = FakeEnerGov(totals)
        ep.pull_backfill(eg, date(2026, 1, 1), date(2026, 2, 1))
        spans = [(c[2] - c[1]).days for c in eg.calls if (c[2] - c[1]).days <= 10]
        self.assertTrue(spans)
        covered = sum(spans)
        self.assertEqual(covered, 31)


if __name__ == "__main__":
    unittest.main()
