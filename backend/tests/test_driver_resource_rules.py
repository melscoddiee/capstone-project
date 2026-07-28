import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pydantic import ValidationError

from app.schemas.resource import DriverResourceUpdate
from app.services import resource_service, route_service


class DriverResourceSchemaTests(unittest.TestCase):
    def test_phone_accepts_digits_only(self):
        self.assertEqual(
            DriverResourceUpdate(phone="08123456789").phone,
            "08123456789",
        )

    def test_phone_rejects_invalid_characters_and_length(self):
        for phone in (
            "abc",
            "08122",
            "+6281234002004",
            "+6281,234002004",
            "0812 3456 789",
        ):
            with self.subTest(phone=phone), self.assertRaises(ValidationError):
                DriverResourceUpdate(phone=phone)


class DriverAvailabilityTests(unittest.TestCase):
    def test_inactive_driver_is_unavailable_even_without_workload_or_leave(self):
        self.assertEqual(
            route_service.derive_availability(
                0,
                0,
                is_unavailable=False,
                driver_status="inactive",
            ),
            "unavailable",
        )

    def test_active_driver_without_workload_or_leave_is_available(self):
        self.assertEqual(
            route_service.derive_availability(
                0,
                0,
                is_unavailable=False,
                driver_status="active",
            ),
            "available",
        )


class DriverMasterSyncTests(unittest.TestCase):
    @patch.object(resource_service, "_fetch_all_rows")
    @patch.object(resource_service, "_update_row")
    def test_sync_does_not_reactivate_existing_inactive_driver(
        self,
        update_row,
        fetch_all_rows,
    ):
        profile = {
            "id": "profile-1",
            "full_name": "Driver Test",
            "phone": "08123456789",
            "role": "driver",
            "requested_role": "driver",
            "status": "approved",
            "site": "ecobali",
        }
        driver = {
            "id": "driver-1",
            "profile_id": "profile-1",
            "driver_code": "DRV-ECO-001",
            "full_name": "Driver Test",
            "phone": "08123456789",
            "status": "inactive",
            "default_vehicle_id": None,
        }
        fetch_all_rows.side_effect = [[profile], [driver], [driver]]

        result = resource_service.sync_driver_master_records()

        self.assertEqual(result, [driver])
        update_row.assert_not_called()

    @patch.object(resource_service, "_update_row")
    @patch.object(resource_service, "_execute_with_retry")
    @patch.object(resource_service, "_get_single_row")
    def test_update_driver_also_updates_linked_profile(
        self,
        get_single_row,
        execute_with_retry,
        update_row,
    ):
        get_single_row.return_value = {
            "id": "driver-1",
            "profile_id": "profile-1",
        }
        execute_with_retry.return_value = SimpleNamespace(
            data=[{"id": "profile-1"}]
        )
        update_row.return_value = {
            "id": "driver-1",
            "phone": "08123456789",
        }

        result = resource_service.update_driver(
            "driver-1",
            {"full_name": "Driver Updated", "phone": "08123456789"},
        )

        self.assertEqual(result["phone"], "08123456789")
        get_single_row.assert_called_once_with("drivers", "driver-1")
        self.assertEqual(
            execute_with_retry.call_args.args[1],
            "updating the linked driver profile",
        )
        update_row.assert_called_once_with(
            "drivers",
            "driver-1",
            {"full_name": "Driver Updated", "phone": "08123456789"},
        )


if __name__ == "__main__":
    unittest.main()
