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

if __name__ == "__main__":
    unittest.main()
