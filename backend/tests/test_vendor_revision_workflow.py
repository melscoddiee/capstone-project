import sys
import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

sys.modules.setdefault(
    "bcrypt",
    SimpleNamespace(
        gensalt=lambda: b"",
        hashpw=lambda value, _salt: value,
        checkpw=lambda value, hashed: value == hashed,
    ),
)

from app.schemas.vendor import VendorDocumentCreate, VendorDocumentReviewRequest, VendorProfileUpdate
from app.services.admin_service import apply_account_action, approve_user_by_admin
from app.services.vendor_service import (
    _move_vendor_to_revision,
    _profile_status_from_vendor_status,
    _vendor_status_from_profile_status,
    request_vendor_document_revision,
    review_vendor_profile,
    submit_vendor_for_review,
    update_vendor_profile,
    upload_vendor_document,
)


def make_vendor(**overrides):
    values = {
        "id": uuid4(),
        "user_id": str(uuid4()),
        "status": "pending",
        "is_active": False,
        "qualification_status": None,
        "operational_status": None,
        "selection_status": None,
        "selection_score": None,
        "selection_recommendation": None,
        "review_note": None,
        "revision_count": 0,
        "last_send_back_reason": None,
        "last_send_back_at": None,
        "revision_updated_at": None,
        "submitted_for_review_at": datetime.utcnow(),
        "submission_snapshot_json": {"submission": "original"},
        "reviewed_by": None,
        "reviewed_at": None,
        "workflow_version": 1,
        "documents": [],
        "capability": None,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


class VendorRevisionWorkflowTests(unittest.TestCase):
    def test_revision_requested_maps_to_send_back_profile_status(self):
        self.assertEqual(_profile_status_from_vendor_status("revision_requested"), "send_back")

    def test_send_back_profile_maps_to_revision_requested_vendor_status(self):
        self.assertEqual(_vendor_status_from_profile_status("send_back"), "revision_requested")

    def test_pending_vendor_profile_is_draft_until_explicit_submission(self):
        self.assertEqual(_profile_status_from_vendor_status("pending", None), "draft")
        self.assertEqual(
            _profile_status_from_vendor_status("pending", datetime.utcnow()),
            "submitted",
        )

    def test_generic_admin_action_cannot_bypass_vendor_workflow(self):
        with self.assertRaises(HTTPException) as action_error:
            apply_account_action(str(uuid4()), "vendor", "accept", None, str(uuid4()))
        with self.assertRaises(HTTPException) as approve_error:
            approve_user_by_admin(str(uuid4()), "vendor", str(uuid4()))

        self.assertEqual(action_error.exception.status_code, 409)
        self.assertEqual(approve_error.exception.status_code, 409)

    @patch("app.services.vendor_service._get_vendor_by_id")
    def test_review_decisions_require_active_submission(self, get_vendor_by_id):
        get_vendor_by_id.return_value = make_vendor(
            status="revision_requested",
            submitted_for_review_at=None,
        )

        with self.assertRaises(HTTPException) as raised:
            review_vendor_profile(
                Mock(),
                str(uuid4()),
                SimpleNamespace(action="reject", reason="Still incomplete"),
                str(uuid4()),
            )

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("active vendor submission", raised.exception.detail)

    @patch("app.services.vendor_service._serialize_vendor")
    @patch("app.services.vendor_service._sync_vendor_review_state")
    @patch("app.services.vendor_service._log_review_event")
    @patch("app.services.vendor_service._get_vendor_by_id")
    def test_send_back_clears_active_submission(
        self,
        get_vendor_by_id,
        _log_event,
        _sync_review_state,
        serialize_vendor,
    ):
        vendor = make_vendor()
        get_vendor_by_id.return_value = vendor
        serialize_vendor.return_value = {"status": "revision_requested"}

        result = review_vendor_profile(
            Mock(),
            str(vendor.id),
            SimpleNamespace(action="send_back", reason="Complete the tax data"),
            str(uuid4()),
        )

        self.assertEqual(result["status"], "revision_requested")
        self.assertIsNone(vendor.submitted_for_review_at)
        self.assertEqual(vendor.review_note, "Complete the tax data")
        self.assertEqual(vendor.revision_count, 1)
        _sync_review_state.assert_called_once()

    @patch("app.services.vendor_service._serialize_vendor")
    @patch("app.services.vendor_service._sync_profile_status")
    @patch("app.services.vendor_service._log_review_event")
    @patch("app.services.vendor_service._get_vendor_by_id")
    @patch("app.services.vendor_service._get_or_create_vendor_for_user")
    def test_save_during_revision_preserves_revision_status(
        self,
        get_or_create,
        get_vendor_by_id,
        _log_event,
        _sync_status,
        serialize_vendor,
    ):
        vendor = make_vendor(status="revision_requested", submitted_for_review_at=None)
        get_or_create.return_value = vendor
        get_vendor_by_id.return_value = vendor
        serialize_vendor.return_value = {"status": vendor.status}

        update_vendor_profile(
            Mock(),
            {"id": vendor.user_id},
            VendorProfileUpdate(company_name="Updated Logistics"),
        )

        self.assertEqual(vendor.status, "revision_requested")
        self.assertEqual(vendor.company_name, "Updated Logistics")
        self.assertIsNotNone(vendor.revision_updated_at)

    @patch("app.services.vendor_service.get_vendor_validation_state")
    @patch("app.services.vendor_service._get_or_create_vendor_for_user")
    def test_resubmit_without_any_change_is_rejected(self, get_or_create, validation_state):
        sent_back_at = datetime.utcnow()
        vendor = make_vendor(
            status="revision_requested",
            submitted_for_review_at=None,
            last_send_back_at=sent_back_at,
            revision_updated_at=None,
            documents=[
                SimpleNamespace(
                    document_type="NPWP",
                    status="verified",
                    updated_at=sent_back_at - timedelta(minutes=1),
                )
            ],
        )
        get_or_create.return_value = vendor
        validation_state.return_value = {
            "profile_complete": True,
            "required_documents_uploaded": True,
        }

        with self.assertRaises(HTTPException) as raised:
            submit_vendor_for_review(Mock(), {"id": vendor.user_id})

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("replace a document", raised.exception.detail)

    @patch("app.services.vendor_service.get_vendor_validation_state")
    @patch("app.services.vendor_service._get_or_create_vendor_for_user")
    def test_rejected_required_document_must_be_replaced_before_resubmit(
        self,
        get_or_create,
        validation_state,
    ):
        sent_back_at = datetime.utcnow()
        vendor = make_vendor(
            status="revision_requested",
            submitted_for_review_at=None,
            last_send_back_at=sent_back_at,
            documents=[
                SimpleNamespace(
                    document_type="NPWP",
                    status="rejected",
                    updated_at=sent_back_at + timedelta(seconds=1),
                )
            ],
        )
        get_or_create.return_value = vendor
        validation_state.return_value = {
            "profile_complete": True,
            "required_documents_uploaded": True,
        }

        with self.assertRaises(HTTPException) as raised:
            submit_vendor_for_review(Mock(), {"id": vendor.user_id})

        self.assertEqual(raised.exception.status_code, 400)
        self.assertIn("Replace rejected required documents", raised.exception.detail)

    @patch("app.services.vendor_service._serialize_vendor")
    @patch("app.services.vendor_service._sync_vendor_review_state")
    @patch("app.services.vendor_service._log_review_event")
    @patch("app.services.vendor_service._get_vendor_by_id")
    def test_document_send_back_is_atomic_and_keeps_document_rejected(
        self,
        get_vendor_by_id,
        _log_event,
        _sync_review_state,
        serialize_vendor,
    ):
        document = SimpleNamespace(
            id=uuid4(),
            document_type="NPWP",
            status="verified",
            evidence_status="accepted",
            reject_reason=None,
            reviewed_by=None,
            reviewed_at=None,
        )
        vendor = make_vendor(documents=[document])
        get_vendor_by_id.return_value = vendor
        serialize_vendor.return_value = {"status": "revision_requested"}

        result = request_vendor_document_revision(
            Mock(),
            str(vendor.id),
            "NPWP",
            VendorDocumentReviewRequest(action="send_back", reason="Upload a readable NPWP"),
            str(uuid4()),
        )

        self.assertEqual(result["status"], "revision_requested")
        self.assertEqual(document.status, "rejected")
        self.assertEqual(document.reject_reason, "Upload a readable NPWP")
        self.assertIsNone(vendor.submitted_for_review_at)
        self.assertEqual(_log_event.call_count, 2)

    def test_fourth_revision_is_rejected(self):
        vendor = make_vendor(revision_count=3)

        with self.assertRaises(HTTPException) as raised:
            _move_vendor_to_revision(vendor, "One more change")

        self.assertEqual(raised.exception.status_code, 400)
        self.assertIn("maximum 3 revision", raised.exception.detail)

    @patch("app.services.vendor_service._serialize_document")
    @patch("app.services.vendor_service._sync_profile_status")
    @patch("app.services.vendor_service._log_review_event")
    @patch("app.services.vendor_service._get_vendor_by_id")
    def test_approved_vendor_required_upload_enters_compliance_review(
        self,
        get_vendor_by_id,
        _log_event,
        _sync_status,
        serialize_document,
    ):
        document = SimpleNamespace(
            id=uuid4(),
            document_type="NPWP",
            file_url="https://old.example/npwp.pdf",
            status="verified",
            evidence_status="accepted",
            reject_reason=None,
            reviewed_by=None,
            reviewed_at=None,
            resubmission_count=0,
        )
        vendor = make_vendor(
            status="approved",
            is_active=True,
            qualification_status="qualified",
            operational_status="active",
            documents=[document],
        )
        get_vendor_by_id.return_value = vendor
        serialize_document.return_value = {"status": "pending"}

        upload_vendor_document(
            Mock(),
            str(vendor.id),
            {"id": vendor.user_id},
            VendorDocumentCreate(document_type="NPWP", file_url="https://new.example/npwp.pdf"),
        )

        self.assertEqual(vendor.qualification_status, "compliance_review")
        self.assertEqual(vendor.operational_status, "suspended")
        self.assertFalse(vendor.is_active)
        self.assertEqual(document.status, "pending")


if __name__ == "__main__":
    unittest.main()
