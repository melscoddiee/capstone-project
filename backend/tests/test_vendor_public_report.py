import sys
import unittest
from datetime import datetime
from types import SimpleNamespace

sys.modules.setdefault(
    "bcrypt",
    SimpleNamespace(
        gensalt=lambda: b"",
        hashpw=lambda value, _salt: value,
        checkpw=lambda value, hashed: value == hashed,
    ),
)

from app.services.vendor_evaluation_service import (
    _serialize_vendor_public_item,
    _serialize_vendor_public_result,
)


class VendorPublicReportTests(unittest.TestCase):
    def test_public_item_includes_stable_criteria_code(self):
        item = SimpleNamespace(
            criteria=SimpleNamespace(
                criteria_code="KPI01",
                criteria_name="On-Time Performance",
                criteria_domain="General",
            ),
            score_category="strong",
            poin=90.0,
            tindak_lanjut=None,
        )

        result = _serialize_vendor_public_item(item)

        self.assertEqual(result["criteria_code"], "KPI01")
        self.assertEqual(result["criteria_name"], "On-Time Performance")

    def test_public_result_never_exposes_internal_scoring_note(self):
        performance = SimpleNamespace(
            weighted_total_score=0.9,
            total_score=90.0,
            ml_prediction="Good",
            feedback="Performance is consistent across the KPI checklist.",
            recommendation="Maintain the current service standard.",
            decision_note="AHP score is 90. ML predicts hold with probability 25%.",
            evaluation_period="2026-06",
            assessment_type="monthly",
            scoring_version="category_range_v1",
            created_at=datetime(2026, 6, 27, 5, 14),
            assessment_items=[],
        )

        result = _serialize_vendor_public_result(performance)

        public_note = result["decision_note"].lower()
        self.assertNotIn("ahp", public_note)
        self.assertNotIn("ml", public_note)
        self.assertNotIn("probability", public_note)
        self.assertIn("vendor-facing operational feedback", public_note)


if __name__ == "__main__":
    unittest.main()
