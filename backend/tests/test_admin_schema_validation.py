import unittest

from pydantic import ValidationError

from app.schemas.admin import AdminCreateUserRequest, AdminUpdateProfileRequest


def _create_user_payload(**overrides):
    payload = {
        "username": "user123",
        "full_name": "Dewi Lestari",
        "email": "dewi@example.com",
        "phone": "08123456789",
        "password": "Password1",
        "role": "driver",
        "site": "ecobali",
    }
    payload.update(overrides)
    return payload


class AdminSchemaValidationTests(unittest.TestCase):
    def test_admin_create_user_allows_numbers_in_username(self):
        request = AdminCreateUserRequest(**_create_user_payload(username="dewi2026"))

        self.assertEqual(request.username, "dewi2026")

    def test_admin_create_user_rejects_numbers_in_full_name(self):
        with self.assertRaisesRegex(
            ValidationError,
            "Full name must not contain numbers",
        ):
            AdminCreateUserRequest(**_create_user_payload(full_name="Dewi Lestari2"))

    def test_admin_update_profile_rejects_numbers_in_full_name(self):
        with self.assertRaisesRegex(
            ValidationError,
            "Full name must not contain numbers",
        ):
            AdminUpdateProfileRequest(full_name="Dewi2")

    def test_admin_update_profile_accepts_name_punctuation(self):
        request = AdminUpdateProfileRequest(full_name="Dewi O'Connor-Sari")

        self.assertEqual(request.full_name, "Dewi O'Connor-Sari")


if __name__ == "__main__":
    unittest.main()
