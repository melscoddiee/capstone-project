import unittest

from pydantic import ValidationError

from app.schemas.service_application import ServiceApplicationCreate


def valid_payload(**overrides):
    payload = {
        "customer_name": "Household Customer",
        "email": "household@example.com",
        "phone": "08123456789",
        "customer_type": "household",
        "address": "Jl. Pantai Batu Bolong, Canggu",
        "house_number": "1",
        "address_note": "Blue gate beside the minimarket",
        "waste_placement_instruction": "Place waste to the left of the front gate",
        "pickup_point_photo_url": "profiles/00000000-0000-0000-0000-000000000001/customer-pickup-points/house.jpg",
        "district": "Kuta Utara",
        "city_regency": "Badung",
        "latitude": -8.647817,
        "longitude": 115.138519,
        "non_organic_package": "medium_40l",
        "organic_package": "none",
        "pickup_day": "monday",
        "pickup_day_preferences": ["monday"],
        "frequency_per_week": 1,
    }
    payload.update(overrides)
    return payload


class ServiceApplicationScopeTests(unittest.TestCase):
    def test_household_non_organic_application_is_accepted(self):
        application = ServiceApplicationCreate(**valid_payload())

        self.assertEqual(application.customer_type, "household")
        self.assertEqual(application.non_organic_package, "medium_40l")
        self.assertEqual(application.organic_package, "none")

    def test_business_application_is_rejected(self):
        with self.assertRaises(ValidationError):
            ServiceApplicationCreate(**valid_payload(customer_type="business", business_name="Example Business"))

    def test_organic_application_is_rejected(self):
        with self.assertRaisesRegex(ValidationError, "organic service is outside"):
            ServiceApplicationCreate(**valid_payload(organic_package="bucket_1"))

    def test_non_organic_package_is_required(self):
        with self.assertRaisesRegex(ValidationError, "non-organic service package"):
            ServiceApplicationCreate(**valid_payload(non_organic_package="none"))

    def test_non_standard_non_organic_package_is_rejected(self):
        with self.assertRaises(ValidationError):
            ServiceApplicationCreate(**valid_payload(non_organic_package="other"))

    def test_pickup_point_identity_is_required(self):
        for field_name in (
            "house_number",
            "address_note",
            "waste_placement_instruction",
            "pickup_point_photo_url",
        ):
            payload = valid_payload()
            payload.pop(field_name)
            with self.subTest(field_name=field_name), self.assertRaises(ValidationError):
                ServiceApplicationCreate(**payload)

    def test_whatsapp_number_must_have_valid_digit_count(self):
        with self.assertRaisesRegex(ValidationError, "9 to 15 digits"):
            ServiceApplicationCreate(**valid_payload(phone="12345678"))

    def test_pickup_point_photo_must_use_private_profile_path(self):
        with self.assertRaisesRegex(ValidationError, "private customer pickup-point upload"):
            ServiceApplicationCreate(**valid_payload(pickup_point_photo_url="https://example.com/house.jpg"))

if __name__ == "__main__":
    unittest.main()
