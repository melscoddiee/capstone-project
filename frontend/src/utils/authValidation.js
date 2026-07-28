export const PASSWORD_MIN_LENGTH = 8

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i
const PASSWORD_UPPERCASE_PATTERN = /[A-Z]/
const PASSWORD_LOWERCASE_PATTERN = /[a-z]/
const PASSWORD_NUMBER_PATTERN = /\d/
const PHONE_PATTERN = /^\d{8,15}$/
const FULL_NAME_NUMBER_PATTERN = /\p{N}/u

export function sanitizePhoneNumber(value) {
  return String(value || "").replace(/\D+/g, "")
}

export function sanitizeFullName(value) {
  return String(value || "").replace(/\p{N}+/gu, "")
}

export function validateRequired(value, message) {
  return String(value || "").trim() ? "" : message
}

export function validateFullName(value, t, options = {}) {
  const fullName = String(value || "").trim()
  const { required = true, requiredMessage } = options
  const translate =
    typeof t === "function" ? t : (_key, fallback) => fallback

  if (!fullName) {
    return required
      ? requiredMessage ||
          translate("validation.full_name_required", "Full name is required.")
      : ""
  }

  if (FULL_NAME_NUMBER_PATTERN.test(fullName)) {
    return translate(
      "validation.full_name_no_numbers",
      "Full name must not contain numbers."
    )
  }

  return ""
}

export function validateEmail(value, t, options = {}) {
  const trimmedValue = String(value || "").trim()
  const { required = true } = options

  if (!trimmedValue) {
    return required
      ? t("validation.email_required", "Email is required.")
      : ""
  }

  if (!EMAIL_PATTERN.test(trimmedValue)) {
    return t("validation.email_invalid", "Enter a valid email address.")
  }

  return ""
}

export function validatePassword(value, t, options = {}) {
  const password = String(value || "")
  const { required = true, enforceStrength = true } = options

  if (!password) {
    return required
      ? t("validation.password_required", "Password is required.")
      : ""
  }

  if (!enforceStrength) {
    return ""
  }

  if (
    password.length < PASSWORD_MIN_LENGTH ||
    !PASSWORD_UPPERCASE_PATTERN.test(password) ||
    !PASSWORD_LOWERCASE_PATTERN.test(password) ||
    !PASSWORD_NUMBER_PATTERN.test(password)
  ) {
    return t(
      "validation.password_weak",
      "Use at least 8 characters with uppercase, lowercase, and a number."
    )
  }

  return ""
}

export function validatePasswordConfirmation(password, confirmPassword, t, options = {}) {
  const safePassword = String(password || "")
  const safeConfirmPassword = String(confirmPassword || "")
  const { required = true } = options

  if (!safeConfirmPassword) {
    return required
      ? t(
          "validation.confirm_password_required",
          "Confirm password is required."
        )
      : ""
  }

  if (safePassword !== safeConfirmPassword) {
    return t("validation.confirm_password_mismatch", "Passwords do not match.")
  }

  return ""
}

export function validatePhoneNumber(value, t, options = {}) {
  const phoneNumber = String(value || "").trim()
  const { required = true } = options

  if (!phoneNumber) {
    return required
      ? t("validation.phone_required", "Phone number is required.")
      : ""
  }

  if (!PHONE_PATTERN.test(phoneNumber)) {
    return t(
      "validation.phone_invalid",
      "Phone number must contain 8 to 15 digits only."
    )
  }

  return ""
}

export function validateIdentifier(value, t) {
  const trimmedValue = String(value || "").trim()

  if (!trimmedValue) {
    return t(
      "validation.identifier_required",
      "Username or email is required."
    )
  }

  if (trimmedValue.includes("@")) {
    return validateEmail(trimmedValue, t)
  }

  return ""
}
