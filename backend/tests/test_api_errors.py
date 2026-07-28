from app.core.api_errors import error_code_for_http_exception, error_payload


def test_specific_error_code_is_inferred_from_detail():
    assert error_code_for_http_exception(404, "Route not found") == "api.route_not_found"
    assert error_code_for_http_exception(409, "Username is already registered") == "api.username_taken"


def test_generic_error_code_uses_http_status():
    assert error_code_for_http_exception(403, "Custom authorization detail") == "api.forbidden"
    assert error_code_for_http_exception(422, [{"msg": "invalid"}]) == "api.validation_failed"


def test_explicit_structured_error_code_takes_priority():
    detail = {
        "detail": "Diagnostic detail",
        "error_code": "api.custom_error",
        "error_params": {"field": "email"},
    }
    assert error_payload(400, detail) == {
        "detail": "Diagnostic detail",
        "error_code": "api.custom_error",
        "error_params": {"field": "email"},
    }
