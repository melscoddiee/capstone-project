import unittest

from pydantic import ValidationError

from app.schemas.admin import AdminCompetencyScheduleRequest, AdminSimVerificationRequest
from app.services.driver_competency_service import (
    _effective_sim_verification,
    is_sim_compatible,
    normalize_sim_class,
    normalize_vehicle_type,
    parse_sim_ocr_text,
    required_sim_for_vehicle,
)


class DriverCompetencyRuleTests(unittest.TestCase):
    def test_competency_schedule_requires_valid_contact_and_complete_details(self):
        with self.assertRaises(ValidationError):
            AdminCompetencyScheduleRequest(
                vehicle_type="pickup",
                scheduled_at="2026-08-09T10:00:00+07:00",
                test_location="Bali",
                assessor_name="Riska",
                contact_phone="123",
                notes="Bring the required documents",
            )

        schedule = AdminCompetencyScheduleRequest(
            vehicle_type="pickup",
            scheduled_at="2026-08-09T10:00:00+07:00",
            test_location="Bali",
            assessor_name="Riska",
            contact_phone="+62 812-3456-7890",
            notes="Bring the required documents",
        )
        self.assertEqual(schedule.contact_phone, "+62 812-3456-7890")

    def test_pickup_uses_sim_a_requirement(self):
        self.assertEqual(required_sim_for_vehicle("pickup"), "SIM A")
        self.assertTrue(is_sim_compatible("SIM A", "SIM A"))
        self.assertTrue(is_sim_compatible("SIM B1", "SIM A"))
        self.assertFalse(is_sim_compatible("SIM C", "SIM A"))

    def test_vehicle_and_sim_aliases_are_normalized(self):
        self.assertEqual(normalize_vehicle_type("Box Truck"), "box_truck")
        self.assertEqual(normalize_vehicle_type("Motorbike"), "motor")
        self.assertEqual(normalize_sim_class("B I UMUM"), "SIM B1 UMUM")

    def test_ocr_parser_extracts_class_number_and_expiry(self):
        parsed = parse_sim_ocr_text(
            "SURAT IZIN MENGEMUDI SIM A\n"
            "NAMA: RISKA MELLY AGUSTIN TEMPAT LAHIR DENPASAR\n"
            "NO. 1234 5678 9012\n"
            "BERLAKU SAMPAI 17-08-2030"
        )

        self.assertEqual(parsed["sim_class"], "SIM A")
        self.assertEqual(parsed["sim_number"], "123456789012")
        self.assertEqual(parsed["expiry_date"], "2030-08-17")
        self.assertEqual(parsed["detected_name"], "RISKA MELLY AGUSTIN")
        self.assertTrue(parsed["document_likely_sim"])
        self.assertEqual(parsed["document_type"], "indonesian_driving_license")

    def test_unreadable_ocr_stays_incomplete(self):
        parsed = parse_sim_ocr_text("blurred image without structured fields")
        self.assertIsNone(parsed["sim_class"])
        self.assertIsNone(parsed["expiry_date"])
        self.assertFalse(parsed["document_likely_sim"])

    def test_non_sim_poster_cannot_create_false_class_or_expiry(self):
        parsed = parse_sim_ocr_text(
            "WASTE 4 CHANGE SMART INTEGRATED LOGISTIC MANAGEMENT SYSTEM\n"
            "VENDOR SELECTION EVALUATION SIM C\n"
            "ROUTE OPERATIONS VENDOR PROCUREMENT 06-08-2026"
        )

        self.assertFalse(parsed["document_likely_sim"])
        self.assertEqual(parsed["document_type"], "unknown")
        self.assertIsNone(parsed["sim_class"])
        self.assertIsNone(parsed["sim_number"])
        self.assertIsNone(parsed["expiry_date"])

    def test_title_without_licence_fields_is_not_enough(self):
        parsed = parse_sim_ocr_text("DRIVING LICENSE promotional banner SIM A 17-08-2030")

        self.assertFalse(parsed["document_likely_sim"])
        self.assertIsNone(parsed["sim_class"])
        self.assertIsNone(parsed["expiry_date"])

    def test_legacy_false_positive_is_cleared_on_read(self):
        verification = _effective_sim_verification(
            {
                "ocr_raw_text": "SMART LOGISTIC MANAGEMENT SYSTEM VENDOR C 06-08-2026",
                "ocr_status": "completed",
                "sim_class": "SIM C",
                "expiry_date": "2026-08-06",
                "validation_status": "manual_review",
                "verified_at": None,
            }
        )

        self.assertEqual(verification["ocr_status"], "failed")
        self.assertIsNone(verification["sim_class"])
        self.assertIsNone(verification["expiry_date"])
        self.assertFalse(verification["document_likely_sim"])

    def test_admin_review_remains_authoritative_after_weak_ocr(self):
        verification = _effective_sim_verification(
            {
                "ocr_raw_text": "partially unreadable scan",
                "ocr_status": "manual_review",
                "sim_class": "SIM A",
                "expiry_date": "2030-08-17",
                "validation_status": "valid",
                "verified_at": "2026-08-06T10:00:00+00:00",
            }
        )

        self.assertEqual(verification["validation_status"], "valid")
        self.assertEqual(verification["sim_class"], "SIM A")

    def test_two_digit_birth_year_is_not_shifted_to_future(self):
        parsed = parse_sim_ocr_text(
            "SURAT IZIN MENGEMUDI A NAMA: DRIVER ALAMAT: JAKARTA "
            "TGL LAHIR: 04-02-55"
        )

        self.assertTrue(parsed["document_likely_sim"])
        self.assertIsNone(parsed["expiry_date"])

    def test_detail_pass_infers_latest_date_as_expiry(self):
        parsed = parse_sim_ocr_text(
            "SURAT IZIN MENGEMUDI A NAMA: DRIVER ALAMAT: JAKARTA "
            "TGL LAHIR: 04-02-1955 JAKARTA 26-02-2011 "
            "OCR DETAIL PASS Ay sia: 04-02-2016"
        )

        self.assertEqual(parsed["sim_class"], "SIM A")
        self.assertEqual(parsed["expiry_date"], "2016-02-04")
        self.assertEqual(parsed["expiry_source"], "multiple_date_inference")

    def test_new_sim_layout_infers_class_a_from_vehicle_description(self):
        parsed = parse_sim_ocr_text(
            "INDONESIA DRIVING LICENSE SURAT IZIN MENGEMUDI "
            "NAMA/NAME DRIVER TEMPAT, TGL LAHIR/PLACE, DATE OF BIRTH "
            "BARJA TONGAH, 14-02-2005 MOBIL PENUM PANG PRIBADI "
            "PASSENGER CAR/PERSONAL GOODS ALAMAT/ADDRESS SIMALUNGUN "
            "PEKERJAAN/OCCUPATION PELAJAR DITERBITKAN OLEH/ISSUED BY "
            "POLRES SERDANG BEDAGAI 26-08-2029"
        )

        self.assertTrue(parsed["document_likely_sim"])
        self.assertEqual(parsed["sim_class"], "SIM A")
        self.assertEqual(parsed["expiry_date"], "2029-08-26")

    def test_new_sim_layout_survives_unreadable_title(self):
        parsed = parse_sim_ocr_text(
            "1208075402050002 A\n"
            "Nama/Name VALENCIA GREACE S DAMANIK\n"
            "Tempat, Tgl Lahir/Place, Date of Birth\n"
            "Mobil Penum pang Pribadi\n"
            "BARJA TONGAH, 14-02-2005\n"
            "Passenger car/Personal goods\n"
            "Gol Darah/Blood type Jenis Kelamin/Sex WANITA\n"
            "Alamat/Address SIMALUNGUN\n"
            "Pekerjaan/Occupation PELAJAR/MHS\n"
            "Diterbitkan Oleh/Issued By POLRES SERDANG BEDAGAI 26-08-2029"
        )

        self.assertTrue(parsed["document_likely_sim"])
        self.assertEqual(parsed["sim_number"], "1208075402050002")
        self.assertEqual(parsed["sim_class"], "SIM A")
        self.assertEqual(parsed["expiry_date"], "2029-08-26")
        self.assertIn("vehicle_class_description", parsed["document_markers"])

    def test_vehicle_description_does_not_validate_non_sim_document(self):
        parsed = parse_sim_ocr_text(
            "PASSENGER CAR PERSONAL GOODS A 26-08-2029 promotional poster"
        )

        self.assertFalse(parsed["document_likely_sim"])
        self.assertIsNone(parsed["sim_class"])
        self.assertIsNone(parsed["expiry_date"])

    def test_single_unlabelled_date_is_never_used_as_expiry(self):
        parsed = parse_sim_ocr_text(
            "SURAT IZIN MENGEMUDI A NAMA: DRIVER ALAMAT: JAKARTA "
            "TGL LAHIR: 04-02-1955"
        )

        self.assertIsNone(parsed["expiry_date"])

    def test_all_admin_sim_decision_fields_are_required(self):
        with self.assertRaises(ValidationError):
            AdminSimVerificationRequest(
                sim_number="",
                sim_class="SIM A",
                expiry_date="2030-08-17",
                validation_status="valid",
                validation_notes="",
                manual_checks={
                    "document_is_sim": True,
                    "number_matches": True,
                    "class_matches": True,
                    "expiry_matches": True,
                    "sim_not_expired": True,
                },
            )

    def test_valid_sim_decision_requires_every_manual_check(self):
        with self.assertRaises(ValidationError):
            AdminSimVerificationRequest(
                sim_number="123456789012",
                sim_class="SIM A",
                expiry_date="2030-08-17",
                validation_status="valid",
                validation_notes="Compared with the uploaded SIM.",
                manual_checks={
                    "document_is_sim": True,
                    "number_matches": True,
                    "class_matches": False,
                    "expiry_matches": True,
                    "sim_not_expired": True,
                },
            )

    def test_send_back_can_be_saved_when_ocr_fields_are_unreadable(self):
        request = AdminSimVerificationRequest(
            validation_status="revision_needed",
            validation_notes="Upload a clearer SIM photo.",
            manual_checks={
                "document_is_sim": False,
                "number_matches": False,
                "class_matches": False,
                "expiry_matches": False,
                "sim_not_expired": False,
            },
        )

        self.assertEqual(request.validation_status, "revision_needed")
        self.assertIsNone(request.sim_number)


if __name__ == "__main__":
    unittest.main()
