import unittest
import sys
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

sys.modules.setdefault(
    "bcrypt",
    SimpleNamespace(
        gensalt=lambda: b"",
        hashpw=lambda value, _salt: value,
        checkpw=lambda value, hashed: value == hashed,
    ),
)

from app.services.vendor_service import (
    REQUIRED_DOCUMENT_TYPES,
    get_vendor_dashboard_summary,
    get_vendor_validation_state,
)
from app.services.vendor_evaluation_service import get_vendor_evaluation_rankings


def _vendor(
    *,
    status="approved",
    qualification_status="qualified",
    selection_status="preferred",
    document_status="approved",
):
    vendor_id = uuid4()
    documents = [
        SimpleNamespace(document_type=document_type, status=document_status)
        for document_type in REQUIRED_DOCUMENT_TYPES
    ]
    return SimpleNamespace(
        id=vendor_id,
        name="Stage Test Vendor",
        company_name="Stage Test Vendor",
        status=status,
        qualification_status=qualification_status,
        selection_status=selection_status,
        company=None,
        capability=SimpleNamespace(
            vehicle_type="Truck",
            service_type="Freight",
            capacity_unit="10 ton",
        ),
        documents=documents,
        contact_person="Procurement Contact",
        email="stage-test@example.com",
        phone="08123456789",
        address="Jl. Test",
        business_type="Logistics",
        tax_number="NPWP-TEST",
        service_coverage="Bali",
        pricing_model="per trip",
        payment_term="30 days",
        price_range_min=100,
        price_range_max=200,
    )


class VendorDashboardStageGatingTests(unittest.TestCase):
    def test_only_selected_and_fully_ready_vendor_enters_evaluation_stage(self):
        selected = _vendor()
        waiting_for_selection = _vendor(selection_status=None)
        back_in_document_review = _vendor(document_status="pending")

        self.assertTrue(get_vendor_validation_state(selected)["in_evaluation_stage"])
        self.assertFalse(get_vendor_validation_state(waiting_for_selection)["in_evaluation_stage"])
        self.assertFalse(get_vendor_validation_state(back_in_document_review)["in_evaluation_stage"])

    def test_ranking_rejects_vendor_that_is_no_longer_in_evaluation_stage(self):
        review_stage = _vendor(document_status="pending")
        query = Mock()
        query.filter.return_value = query
        query.all.return_value = [review_stage]
        db = Mock()
        db.query.return_value = query

        self.assertEqual(get_vendor_evaluation_rankings(db), [])

    def test_dashboard_summary_ignores_historical_score_outside_current_stage(self):
        eligible = _vendor()
        review_stage = _vendor(selection_status=None)
        eligible_id = str(eligible.id)
        review_id = str(review_stage.id)
        validation_states = {
            eligible_id: {
                "profile_complete": True,
                "required_documents_uploaded": True,
                "documents_approved": True,
                "ready_for_evaluation": True,
                "in_evaluation_stage": True,
                "ready_for_selection": False,
                "document_status": "verified",
            },
            review_id: {
                "profile_complete": True,
                "required_documents_uploaded": True,
                "documents_approved": True,
                "ready_for_evaluation": True,
                "in_evaluation_stage": False,
                "ready_for_selection": False,
                "document_status": "verified",
            },
        }
        performances = [
            SimpleNamespace(
                vendor_id=eligible_id,
                total_score=80.0,
                ml_prediction="Good",
            )
        ]
        query = Mock()
        query.all.return_value = [eligible, review_stage]
        requested_vendor_ids = []

        def latest_performances(_db, vendor_ids):
            requested_vendor_ids.extend(vendor_ids)
            return performances

        with (
            patch(
                "app.services.vendor_service._vendor_query",
                return_value=query,
            ),
            patch(
                "app.services.vendor_service.get_vendor_validation_state",
                side_effect=lambda vendor: validation_states[str(vendor.id)],
            ),
            patch(
                "app.services.vendor_service._latest_monthly_performances",
                side_effect=latest_performances,
            ),
        ):
            summary = get_vendor_dashboard_summary(Mock())

        self.assertEqual(requested_vendor_ids, [eligible_id])
        self.assertEqual(summary["vendors"]["ready_for_evaluation"], 1)
        self.assertEqual(summary["evaluations"]["eligible_count"], 1)
        self.assertEqual(summary["evaluations"]["evaluated_count"], 1)
        self.assertEqual(summary["evaluations"]["top_vendor"]["id"], eligible_id)
        self.assertEqual(summary["evaluations"]["not_evaluated"], 0)


if __name__ == "__main__":
    unittest.main()
