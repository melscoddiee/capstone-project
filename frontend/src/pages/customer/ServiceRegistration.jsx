import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import logoImage from "../../assets/images/logo.jpg"
import DriverLayout from "../../components/layout/DriverLayout"
import Select from "../../components/ui/Select"
import { useAuth } from "../../hooks/useAuth"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import {
  createCustomerServicePayment,
  getCustomerServiceOverview,
  submitCustomerServiceApplication,
  submitServiceApplication,
} from "../../lib/serviceRegistrationApi"
import { uploadCustomerPickupPointPhotoToStorage } from "../../lib/storage"
import { getCustomerMenu } from "./customerNavigation"
import { sanitizeFullName } from "../../utils/authValidation"

const CUSTOMER_TEST_SUPPORT_EMAIL = "customer-testing@wastecollection.test"
const MAX_PICKUP_POINT_PHOTO_SIZE_BYTES = 10 * 1024 * 1024

const initialForm = {
  customer_name: "",
  email: "",
  phone: "",
  customer_type: "household",
  business_name: "",
  province: "Bali",
  address: "",
  house_number: "",
  address_note: "",
  waste_placement_instruction: "",
  village: "",
  district: "Kuta Utara",
  city_regency: "Badung",
  service_area: "Kuta Utara",
  latitude: "",
  longitude: "",
  non_organic_package: "none",
  organic_package: "none",
  pickup_day: "monday",
  pickup_day_preferences: ["monday"],
  frequency_per_week: "1",
  subscription_duration_option: "6",
  subscription_months: "6",
  custom_subscription_months: "",
  preferred_start_date: "",
  additional_note: "",
}

const baliServiceAreas = {
  Badung: ["Kuta Utara", "Kuta Selatan", "Mengwi", "Kuta", "Abiansemal"],
  Denpasar: ["Denpasar Selatan", "Denpasar Barat", "Denpasar Timur", "Denpasar Utara"],
  Gianyar: ["Ubud", "Sukawati", "Tegallalang", "Tampaksiring", "Blahbatuh", "Payangan"],
  Tabanan: ["Kediri", "Tabanan"],
}

const pickupDayOptions = [
  ["monday", "Monday"],
  ["tuesday", "Tuesday"],
  ["wednesday", "Wednesday"],
  ["thursday", "Thursday"],
  ["friday", "Friday"],
  ["saturday", "Saturday"],
  ["sunday", "Sunday"],
]

const packageCatalog = [
  {
    code: "non_organic_m",
    title: "Non-organic Set M",
    subtitle: "1 red M bin + 1 green M bin",
    price: "Rp 150.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "medium_40l",
    priceIdr: 150000,
    available: true,
  },
  {
    code: "non_organic_l",
    title: "Non-organic Set L",
    subtitle: "1 red L bin + 1 green L bin",
    price: "Rp 175.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "large_120l",
    priceIdr: 175000,
    available: true,
  },
  {
    code: "non_organic_xl",
    title: "Non-organic Set XL",
    subtitle: "1 black XL bin",
    price: "Rp 295.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "extra_large_200l",
    priceIdr: 295000,
    available: true,
    note: "Bin price excluded",
  },
]

const subscriptionOptions = [
  ["6", "6 months"],
  ["9", "9 months"],
  ["12", "12 months"],
  ["custom", "Custom duration"],
]

const baliTestLocation = {
  address: "Jl. Pantai Batu Bolong, Canggu, Kuta Utara, Badung, Bali",
  address_note: "Testing pickup point for local development",
  village: "Canggu",
  district: "Kuta Utara",
  city_regency: "Badung",
  service_area: "Kuta Utara",
  latitude: "-8.647817",
  longitude: "115.138519",
}

// Defense demo only: set this to false after the demo before the next production deployment.
const enableBaliTestLocationForDefenseDemo = true

function canUseBaliTestLocation() {
  return enableBaliTestLocationForDefenseDemo
    || import.meta.env.DEV
    || ["localhost", "127.0.0.1"].includes(window.location.hostname)
}

function Field({ label, children, required = false, full = false }) {
  return (
    <label className={`block ${full ? "md:col-span-2" : ""}`}>
      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
        {label} {required ? <span className="text-rose-500">*</span> : null}
      </span>
      <div className="mt-2">{children}</div>
    </label>
  )
}

function FloatingNotice({ tone = "error", message, onClose }) {
  const { t } = usePreferences()
  if (!message) return null

  const palette =
    tone === "success"
      ? {
          wrapper: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-300/60 dark:bg-slate-950 dark:text-emerald-100",
          button: "border-emerald-200 bg-white/80 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-300/30 dark:bg-emerald-400/10 dark:text-emerald-100 dark:hover:bg-emerald-400/20",
        }
      : {
          wrapper: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-300/60 dark:bg-slate-950 dark:text-rose-100",
          button: "border-rose-200 bg-white/80 text-rose-700 hover:bg-rose-100 dark:border-rose-300/30 dark:bg-rose-400/10 dark:text-rose-100 dark:hover:bg-rose-400/20",
        }

  return (
    <div className="customer-service-floating-notice fixed right-5 top-24 z-[80] w-[min(420px,calc(100vw-2.5rem))] animate-[slideIn_.18s_ease-out]">
      <div className={`rounded-2xl border px-4 py-3 shadow-[0_22px_70px_rgba(15,23,42,0.18)] ${palette.wrapper}`}>
        <div className="flex items-start gap-3">
          <p className="flex-1 text-sm font-semibold leading-6">{message}</p>
          <button
            type="button"
            onClick={onClose}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border text-lg leading-none transition ${palette.button}`}
            aria-label={t("pickup.close_alert", "Close alert")}
          >
            ×
          </button>
        </div>
      </div>
    </div>
  )
}

function inputClass() {
  return "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-teal-400/20"
}

function inputErrorClass() {
  return "border-rose-400 bg-rose-50/60 focus:border-rose-500 focus:ring-rose-100 dark:border-rose-400/70 dark:bg-rose-500/10 dark:focus:ring-rose-400/20"
}

function selectedPackageCodes(form) {
  const codes = []
  const nonOrganic = packageCatalog.find((item) => item.wasteType === "non_organic" && item.formValue === form.non_organic_package)
  if (nonOrganic) codes.push(nonOrganic.code)
  return codes
}

function normalizePickupDays(days, maxDays) {
  const uniqueDays = [...new Set(days.filter(Boolean))]
  return uniqueDays.slice(0, maxDays)
}

function formatCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0)
}

function formatDateTime(value) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function formatReadable(value) {
  return String(value || "-").replace(/_/g, " ")
}

function isBaliCoordinate(latitude, longitude) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -8.95 && lat <= -8.05 && lng >= 114.35 && lng <= 115.75
}

function isValidWhatsappPhone(value) {
  const digits = String(value || "").replace(/\D/g, "")
  return digits.length >= 9 && digits.length <= 15
}

function formatDetectedAddress(address = {}) {
  const road = address.road || address.pedestrian || address.footway || address.neighbourhood || ""
  const place = address.suburb || address.village || address.hamlet || address.town || ""
  const city = address.city || address.county || address.state_district || ""
  return [road, place, city].filter(Boolean).join(", ")
}

export default function ServiceRegistration() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = usePreferences()
  const [form, setForm] = useState(initialForm)
  const [submitting, setSubmitting] = useState(false)
  const [locationLoading, setLocationLoading] = useState(false)
  const [redirectingPayment, setRedirectingPayment] = useState(false)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [existingApplication, setExistingApplication] = useState(null)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [pickupPointPhoto, setPickupPointPhoto] = useState(null)
  const [pickupPointPhotoPreview, setPickupPointPhotoPreview] = useState("")
  const [uploadedPickupPointPhoto, setUploadedPickupPointPhoto] = useState("")
  const [error, setError] = useState("")
  const [result, setResult] = useState(null)
  const canUseTestLocation = canUseBaliTestLocation()

  useEffect(() => {
    if (!user) return
    setForm((current) => ({
      ...current,
      customer_name: current.customer_name || user.full_name || "",
      email: current.email || user.email || "",
      phone: current.phone || user.phone || "",
    }))
  }, [user])

  useEffect(() => {
    if (!pickupPointPhoto) {
      setPickupPointPhotoPreview("")
      return undefined
    }

    const objectUrl = URL.createObjectURL(pickupPointPhoto)
    setPickupPointPhotoPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [pickupPointPhoto])

  useEffect(() => {
    if (!user) return

    let active = true
    setOverviewLoading(true)
    getCustomerServiceOverview()
      .then((overview) => {
        if (!active) return
        setExistingApplication(overview?.application || null)
      })
      .catch((loadError) => {
        if (!active) return
        setError(loadError.message || t("customer.service.err_load", "Unable to load your current service registration."))
      })
      .finally(() => {
        if (active) setOverviewLoading(false)
      })

    return () => {
      active = false
    }
  }, [user, t])

  const canSubmit = useMemo(() => {
    return (
      form.customer_name.trim() &&
      form.email.trim() &&
      isValidWhatsappPhone(form.phone) &&
      form.address.trim() &&
      form.house_number.trim() &&
      form.address_note.trim() &&
      form.waste_placement_instruction.trim() &&
      (pickupPointPhoto || uploadedPickupPointPhoto) &&
      form.district.trim() &&
      form.city_regency.trim() &&
      form.latitude !== "" &&
      form.longitude !== "" &&
      isBaliCoordinate(form.latitude, form.longitude) &&
      form.pickup_day_preferences.length === Number(form.frequency_per_week) &&
      Number(form.subscription_months) >= 6 &&
      Number(form.subscription_months) <= 36 &&
      form.non_organic_package !== "none"
    )
  }, [form, pickupPointPhoto, uploadedPickupPointPhoto])

  function selectPickupPointPhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setError(t("customer.service.err_pickup_photo_type", "Pickup-point proof must be an image file."))
      event.target.value = ""
      return
    }

    if (file.size > MAX_PICKUP_POINT_PHOTO_SIZE_BYTES) {
      setError(t("customer.service.err_pickup_photo_size", "Pickup-point photo must be 10 MB or smaller."))
      event.target.value = ""
      return
    }

    setError("")
    setPickupPointPhoto(file)
    setUploadedPickupPointPhoto("")
  }

  function updateField(name, value) {
    setForm((current) => {
      if (name === "city_regency") {
        const nextDistrict = baliServiceAreas[value]?.includes(current.district)
          ? current.district
          : baliServiceAreas[value]?.[0] || ""
        return {
          ...current,
          city_regency: value,
          district: nextDistrict,
          service_area: nextDistrict,
        }
      }

      if (name === "district") {
        return {
          ...current,
          district: value,
          service_area: value,
        }
      }

      if (name === "subscription_duration_option") {
        if (value === "custom") {
          return {
            ...current,
            subscription_duration_option: value,
            subscription_months: current.custom_subscription_months || current.subscription_months || "6",
          }
        }

        return {
          ...current,
          subscription_duration_option: value,
          subscription_months: value,
          custom_subscription_months: "",
        }
      }

      if (name === "custom_subscription_months") {
        return {
          ...current,
          custom_subscription_months: value,
          subscription_months: value,
        }
      }

      return {
        ...current,
        [name]: name === "customer_name" ? sanitizeFullName(value) : value,
      }
    })
  }

  function togglePackage(packageItem) {
    setForm((current) => {
      const isSelected = current.non_organic_package === packageItem.formValue
      const pickupDays = normalizePickupDays(current.pickup_day_preferences, 1)
      return {
        ...current,
        customer_type: "household",
        business_name: "",
        non_organic_package: isSelected ? "none" : packageItem.formValue,
        organic_package: "none",
        frequency_per_week: "1",
        pickup_day_preferences: pickupDays,
        pickup_day: pickupDays[0] || "monday",
      }
    })
  }

  function togglePickupDay(day) {
    setForm((current) => {
      const maxDays = Number(current.frequency_per_week)
      const currentDays = current.pickup_day_preferences || []
      const nextDays = currentDays.includes(day)
        ? currentDays.filter((item) => item !== day)
        : currentDays.length < maxDays
          ? [...currentDays, day]
          : currentDays

      return {
        ...current,
        pickup_day_preferences: nextDays,
        pickup_day: nextDays[0] || "",
      }
    })
  }

  async function applyReverseGeocode(latitude, longitude) {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
        { headers: { Accept: "application/json" } }
      )
      if (!response.ok) return
      const data = await response.json()
      const address = data.address || {}
      const detectedAddress = formatDetectedAddress(address) || data.display_name || ""
      const detectedVillage = address.village || address.suburb || address.hamlet || ""
      const detectedCity = address.city || address.county || ""
      const detectedDistrictText = [
        address.city_district,
        address.municipality,
        address.suburb,
        address.village,
        address.state_district,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()

      setForm((current) => ({
        ...current,
        ...(() => {
          const city =
            Object.keys(baliServiceAreas).find((item) => detectedCity.toLowerCase().includes(item.toLowerCase())) ||
            current.city_regency
          const districts = baliServiceAreas[city] || []
          const district =
            districts.find((item) => detectedDistrictText.includes(item.toLowerCase())) ||
            (districts.includes(current.district) ? current.district : districts[0]) ||
            current.district
          return {
            address: current.address || detectedAddress,
            village: current.village || detectedVillage,
            city_regency: city,
            district,
            service_area: district,
          }
        })(),
      }))
    } catch {
      // Reverse geocoding is optional; coordinates are enough for routing validation.
    }
  }

  function detectCurrentLocation() {
    setError("")

    if (!navigator.geolocation) {
      setError(t("customer.service.err_no_geo", "Your browser does not support location detection."))
      return
    }

    setLocationLoading(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude.toFixed(6)
        const longitude = position.coords.longitude.toFixed(6)
        if (!isBaliCoordinate(latitude, longitude)) {
          setError(
            canUseTestLocation
              ? t("customer.service.err_outside_test", "Detected location is outside Bali. For local testing, use the Bali test location button.")
              : t("customer.service.err_outside", "Detected location is outside the supported Bali service area. Please check your location permission or complete the address manually.")
          )
          setLocationLoading(false)
          return
        }
        setForm((current) => ({ ...current, latitude, longitude }))
        applyReverseGeocode(latitude, longitude).finally(() => setLocationLoading(false))
      },
      () => {
        setError(t("customer.service.err_geo_denied", "Unable to get your location. Enable location access in your browser, then try again."))
        setLocationLoading(false)
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    )
  }

  function useBaliTestLocation() {
    setError("")
    setForm((current) => ({
      ...current,
      ...baliTestLocation,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError("")
    setResult(null)

    try {
      if (!user?.id) {
        throw new Error(t("customer.service.err_customer_account_required", "Sign in with a customer account before uploading the pickup-point photo."))
      }

      let pickupPointPhotoReference = uploadedPickupPointPhoto
      if (!pickupPointPhotoReference) {
        if (!pickupPointPhoto) {
          throw new Error(t("customer.service.err_pickup_photo_required", "Upload a front-of-house or pickup-point photo before continuing."))
        }
        const uploadedPhoto = await uploadCustomerPickupPointPhotoToStorage(pickupPointPhoto, user.id)
        pickupPointPhotoReference = uploadedPhoto.storageReference
        setUploadedPickupPointPhoto(pickupPointPhotoReference)
      }

      const submitForm = { ...form }
      delete submitForm.province
      delete submitForm.subscription_duration_option
      delete submitForm.custom_subscription_months
      const payload = {
        ...submitForm,
        customer_type: "household",
        business_name: null,
        organic_package: "none",
        address: form.address,
        pickup_point_photo_url: pickupPointPhotoReference,
        service_area: form.service_area || form.district,
        pickup_day: form.pickup_day_preferences[0] || form.pickup_day,
        pickup_day_preferences: form.pickup_day_preferences,
        subscription_months: Number(form.subscription_months),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        frequency_per_week: 1,
        preferred_start_date: form.preferred_start_date || null,
      }
      const response = user
        ? await submitCustomerServiceApplication(payload)
        : await submitServiceApplication(payload)
      setResult(response)
      if (response?.payment_checkout_url) {
        setRedirectingPayment(true)
        window.location.replace(response.payment_checkout_url)
        return
      }
      if (user) {
        navigate("/customer/dashboard", { replace: true })
        return
      }
      setForm(initialForm)
      setPickupPointPhoto(null)
      setUploadedPickupPointPhoto("")
    } catch (submitError) {
      setError(submitError.message || t("customer.service.err_submit", "Registration could not be submitted."))
    } finally {
      setSubmitting(false)
    }
  }

  async function continueExistingPayment() {
    if (!existingApplication) return
    setError("")

    if (existingApplication.payment_checkout_url) {
      setRedirectingPayment(true)
      window.location.replace(existingApplication.payment_checkout_url)
      return
    }

    setPaymentLoading(true)
    try {
      const payment = await createCustomerServicePayment()
      if (payment?.payment_checkout_url) {
        setRedirectingPayment(true)
        window.location.replace(payment.payment_checkout_url)
        return
      }
      setError(t("customer.service.err_payment_prepare", "Payment link could not be prepared yet. Please try again."))
    } catch (paymentError) {
      setError(paymentError.message || t("customer.service.err_payment_failed", "Failed to prepare payment."))
    } finally {
      setPaymentLoading(false)
    }
  }

  const selectedCodes = selectedPackageCodes(form)
  const selectedPackages = packageCatalog.filter((item) => selectedCodes.includes(item.code))
  const monthlySubtotal = selectedPackages.reduce((total, item) => total + Number(item.priceIdr || 0), 0)
  const subscriptionMonths = Number(form.subscription_months) || 0
  const customDurationSelected = form.subscription_duration_option === "custom"
  const customDurationTouched = customDurationSelected && form.custom_subscription_months !== ""
  const customDurationInvalid = customDurationSelected && (
    form.custom_subscription_months === "" ||
    subscriptionMonths < 6 ||
    subscriptionMonths > 36
  )
  const subscriptionSubtotal = monthlySubtotal * subscriptionMonths
  const vatAmount = Math.round(subscriptionSubtotal * 0.11)
  const paymentTotal = subscriptionSubtotal + vatAmount
  const locationCaptured = isBaliCoordinate(form.latitude, form.longitude)
  const cityOptions = Object.keys(baliServiceAreas)
  const districtOptions = baliServiceAreas[form.city_regency] || []
  const requiredPickupDays = Number(form.frequency_per_week)
  const selectedPickupDays = form.pickup_day_preferences || []
  const pickupDayLimitReached = selectedPickupDays.length >= requiredPickupDays
  const submitButtonLabel = t("customer.service.submit", "Continue to Payment")
  const submittingLabel = t("customer.service.submitting", "Preparing Payment...")
  const hasExistingApplication = Boolean(user && existingApplication)
  const existingPaymentPending =
    hasExistingApplication &&
    existingApplication.payment_status !== "paid" &&
    existingApplication.status === "auto_approved" &&
    existingApplication.subscription_status === "pending_payment"
  const existingBreakdown = existingApplication?.payment_breakdown_json || {}
  const existingMonthlyAmount = existingApplication?.monthly_amount_idr || existingBreakdown.monthly_amount_idr || 0
  const existingSubscriptionMonths = existingApplication?.subscription_months || existingBreakdown.subscription_months || 0
  const existingSubtotal = existingBreakdown.subtotal_idr || existingMonthlyAmount * existingSubscriptionMonths
  const existingVat = existingApplication?.vat_amount_idr || existingBreakdown.vat_amount_idr || 0
  const existingPaymentTotal = existingApplication?.payment_amount_idr || existingBreakdown.total_amount_idr || 0
  const existingNonOrganicPlan = packageCatalog.find(
    (item) => item.wasteType === "non_organic" && item.formValue === existingApplication?.non_organic_package
  )
  const existingPlanNames = [existingNonOrganicPlan?.title].filter(Boolean)
  const existingPickupDays = Array.isArray(existingApplication?.pickup_day_preferences) && existingApplication.pickup_day_preferences.length
    ? existingApplication.pickup_day_preferences
    : [existingApplication?.pickup_day].filter(Boolean)
  const formBlockers = [
    !form.customer_name.trim() ? "customer name missing" : "",
    !form.email.trim() ? "email missing" : "",
    !isValidWhatsappPhone(form.phone) ? "valid WhatsApp phone missing" : "",
    !form.address.trim() ? "address missing" : "",
    !form.house_number.trim() ? "house number missing" : "",
    !form.address_note.trim() ? "house reference missing" : "",
    !form.waste_placement_instruction.trim() ? "waste placement instruction missing" : "",
    !(pickupPointPhoto || uploadedPickupPointPhoto) ? "pickup-point photo missing" : "",
    !locationCaptured ? "valid Bali coordinates missing" : "",
    selectedPickupDays.length !== requiredPickupDays ? "pickup day count does not match frequency" : "",
    customDurationInvalid || subscriptionMonths < 6 || subscriptionMonths > 36 ? "subscription duration must be 6-36 months" : "",
    selectedPackages.length === 0 ? "no package selected" : "",
  ].filter(Boolean)
  useRegisterPageSnapshot({
    pageState: {
      status: overviewLoading ? "loading existing registration" : hasExistingApplication ? existingApplication?.subscription_status || "existing application" : canSubmit ? "ready for payment" : "incomplete form",
    },
    visibleActions: [
      hasExistingApplication && existingPaymentPending ? "Pay Now" : "",
      hasExistingApplication ? "Go to Dashboard" : "",
      !hasExistingApplication ? "Use current location" : "",
      !hasExistingApplication && canUseTestLocation ? "Use Bali test location" : "",
      !hasExistingApplication ? submitButtonLabel : "",
    ].filter(Boolean),
    summaryCards: [
      { label: "Form readiness", value: canSubmit ? "ready" : "blocked" },
      { label: "Selected packages", value: selectedPackages.length || 0 },
      { label: "Pickup days", value: `${selectedPickupDays.length}/${requiredPickupDays}` },
      { label: "Payment total", value: paymentTotal },
    ],
    pageData: {
      applicationStatus: existingApplication?.status || "new application",
      paymentStatus: existingApplication?.payment_status || "not created",
      subscriptionStatus: existingApplication?.subscription_status || "not created",
      readiness: {
        formComplete: Boolean(canSubmit),
        locationCaptured,
        pickupPointIdentityComplete: Boolean(
          form.house_number.trim()
          && form.address_note.trim()
          && form.waste_placement_instruction.trim()
          && (pickupPointPhoto || uploadedPickupPointPhoto)
        ),
        packageSelected: selectedPackages.length > 0,
        pickupDaysMatchFrequency: selectedPickupDays.length === requiredPickupDays,
        durationValid: subscriptionMonths >= 6 && subscriptionMonths <= 36 && !customDurationInvalid,
      },
      readinessBlockers: formBlockers,
      nextRecommendedStep: hasExistingApplication
        ? existingPaymentPending ? "Continue existing payment" : "Review existing service application"
        : formBlockers[0] || "Continue to payment",
    },
  })
  const supportSubject = encodeURIComponent(`Question about plan ${existingApplication?.application_code || ""}`)
  const supportBody = encodeURIComponent(
    `Hi, I have a question about my current waste collection plan.\n\nApplication: ${existingApplication?.application_code || "-"}\nCurrent plan: ${existingPlanNames.join(", ") || "-"}\n`
  )
  const supportUrl = import.meta.env.VITE_CUSTOMER_SUPPORT_URL || `mailto:${CUSTOMER_TEST_SUPPORT_EMAIL}?subject=${supportSubject}&body=${supportBody}`

  const content = (
    <main className={`${user ? "" : "min-h-screen"} bg-[#eef8f9] px-4 py-8 text-slate-900 transition-colors dark:bg-[#071321] dark:text-white sm:px-6`}>
      {redirectingPayment ? (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/80 px-6 text-center text-white backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-[0_28px_80px_rgba(0,0,0,0.35)]">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-teal-300 border-t-transparent" />
            <h2 className="mt-5 text-xl font-bold">{t("customer.service.redirect_title", "Preparing your payment")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              {t("customer.service.redirect_desc", "You will be redirected to choose a payment method. After completing payment, return to the SM4ILS tab.")}
            </p>
          </div>
        </div>
      ) : null}
      <FloatingNotice message={error} tone="error" onClose={() => setError("")} />
      <FloatingNotice message={result ? `${result.application_code} - ${result.message}` : ""} tone="success" onClose={() => setResult(null)} />
      <div className={user ? "w-full" : "mx-auto max-w-6xl"}>
        {!user ? (
          <div className="mb-6 flex items-center justify-between gap-4">
            <Link to="/" className="inline-flex items-center gap-3 text-sm font-semibold text-teal-700 dark:text-teal-300">
              <img src={logoImage} alt="Waste4Change" className="h-10 w-10 rounded-full object-cover" />
              {t("customer.service.brand_link", "Waste Collection Service")}
            </Link>
            <Link to="/customer/register" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-300 dark:hover:text-teal-200">
              {t("customer.service.customer_account", "Customer Account")}
            </Link>
          </div>
        ) : null}

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70 lg:p-7">
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">{t("customer.service.overview_eyebrow", "Customer service overview")}</p>
              <h1 className="mt-3 text-3xl font-bold text-slate-950 dark:text-white">{t("customer.service.overview_title", "Waste Collection Service Registration")}</h1>
              <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("customer.service.overview_desc", "Complete your service details, continue to payment, and track activation from your customer dashboard.")}
              </p>
            </div>
          </div>
        </section>

        {overviewLoading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-slate-900/70">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-teal-500 border-t-transparent" />
            <p className="mt-4 text-sm font-semibold text-slate-500 dark:text-slate-300">{t("customer.service.loading_status", "Loading your registration status...")}</p>
          </section>
        ) : hasExistingApplication ? (
          <section className="space-y-5">
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70 lg:flex-row lg:items-start lg:justify-between lg:p-7">
              <div className="max-w-4xl">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">
                  {t("customer.service.existing_eyebrow", "Existing service registration")}
                </p>
                <h2 className="mt-3 text-2xl font-bold text-slate-950 dark:text-white">
                  {existingApplication.subscription_status === "active"
                    ? t("customer.service.existing_active", "Your service is active")
                    : existingPaymentPending
                      ? t("customer.service.existing_ready", "Your registration is ready for payment")
                      : t("customer.service.existing_review", "Your registration is being reviewed")}
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("customer.service.existing_desc", "Application {code} is already recorded. Manage your current plan and payment details here.", { code: existingApplication.application_code })}
                </p>
                {existingPaymentPending ? (
                  <p className="mt-3 text-sm font-medium text-amber-700 dark:text-amber-300">
                    {t("customer.payment.return_to_sm4ils_tab", "After completing payment, return to the SM4ILS tab.")}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                {existingPaymentPending ? (
                  <button
                    type="button"
                    onClick={continueExistingPayment}
                    disabled={paymentLoading || redirectingPayment}
                    className="rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-[0_14px_30px_rgba(13,148,136,0.22)] transition hover:bg-teal-700 disabled:cursor-wait disabled:bg-slate-300 disabled:shadow-none dark:bg-teal-500 dark:hover:bg-teal-400"
                  >
                    {paymentLoading || redirectingPayment ? t("customer.service.preparing", "Preparing...") : t("customer.service.pay_now", "Pay Now")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => navigate("/customer/dashboard")}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200"
                >
                  {t("customer.service.view_dashboard", "View Dashboard")}
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.card_application", "Application")}</p>
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{t(`status.${existingApplication.status}`, String(existingApplication.status || "-").replace(/_/g, " "))}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.card_payment", "Payment")}</p>
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{t(`status.${existingApplication.payment_status}`, String(existingApplication.payment_status || "-").replace(/_/g, " "))}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.card_subscription", "Subscription")}</p>
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{t(`status.${existingApplication.subscription_status}`, String(existingApplication.subscription_status || "-").replace(/_/g, " "))}</p>
              </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.service.your_plan", "Your Plan")}</h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {t("customer.service.your_plan_desc", "Current service package, pickup frequency, and service area.")}
                    </p>
                  </div>
                  <span className="rounded-xl border border-teal-300 px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-teal-700 dark:border-teal-300/30 dark:text-teal-100">
                    {formatReadable(existingApplication.subscription_status)}
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.plan", "Plan")}</p>
                    <p className="mt-1 text-xl font-bold text-slate-950 dark:text-white">
                      {existingPlanNames.length ? existingPlanNames.join(" + ") : formatReadable(existingApplication.service_type)}
                    </p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {t("customer.service.months_subscription", "{count} months subscription", { count: existingSubscriptionMonths || "-" })}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.pickup_frequency", "Pickup frequency")}</p>
                      <p className="mt-2 font-bold text-slate-950 dark:text-white">{t("customer.service.per_week", "{count}x / week", { count: existingApplication.frequency_per_week || "-" })}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.pickup_day", "Pickup day")}</p>
                      <p className="mt-2 font-bold capitalize text-slate-950 dark:text-white">
                        {existingPickupDays.length ? existingPickupDays.map(formatReadable).join(", ") : "-"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.service_area", "Service area")}</p>
                      <p className="mt-2 font-bold text-slate-950 dark:text-white">{existingApplication.service_area || existingApplication.district || "-"}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.start_date", "Start date")}</p>
                      <p className="mt-2 font-bold text-slate-950 dark:text-white">{existingApplication.preferred_start_date || "-"}</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.change_plan", "Need to change your plan?")}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                      {t("customer.service.change_plan_desc", "Contact support for package changes, schedule questions, or upgrade requests.")}
                    </p>
                    <a
                      href={supportUrl}
                      className="mt-3 inline-flex rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400"
                    >
                      {t("customer.service.contact_support", "Contact Support")}
                    </a>
                  </div>
                </div>
              </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.service.invoice_summary", "Invoice Summary")}</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {t("customer.service.invoice_summary_desc", "Subscription duration and payment details for this registration.")}
                  </p>
                </div>
                <p className="text-2xl font-bold text-slate-950 dark:text-white">{formatCurrency(existingPaymentTotal)}</p>
              </div>
              <div className="mt-5 grid gap-4 text-sm md:grid-cols-2">
                <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.duration", "Duration")}</span>
                    <strong className="text-slate-900 dark:text-white">{t("customer.service.months", "{count} months", { count: existingSubscriptionMonths || "-" })}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.monthly_amount", "Monthly amount")}</span>
                    <strong className="text-slate-900 dark:text-white">{formatCurrency(existingMonthlyAmount)}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.subtotal", "Subtotal")}</span>
                    <strong className="text-slate-900 dark:text-white">{formatCurrency(existingSubtotal)}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.vat", "VAT 11%")}</span>
                    <strong className="text-slate-900 dark:text-white">{formatCurrency(existingVat)}</strong>
                  </div>
                </div>
                <div className="min-w-0 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
                  <div className="flex min-w-0 justify-between gap-4">
                    <span className="shrink-0 text-slate-500 dark:text-slate-400">{t("customer.service.invoice_id", "Invoice ID")}</span>
                    <strong className="min-w-0 break-all text-right text-slate-900 dark:text-white">{existingApplication.payment_invoice_id || "-"}</strong>
                  </div>
                  <div className="flex min-w-0 justify-between gap-4">
                    <span className="shrink-0 text-slate-500 dark:text-slate-400">{t("customer.service.reference", "Reference")}</span>
                    <strong className="min-w-0 break-all text-right text-slate-900 dark:text-white">{existingApplication.payment_reference || "-"}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.due_date", "Due date")}</span>
                    <strong className="text-right text-slate-900 dark:text-white">{formatDateTime(existingApplication.payment_due_at)}</strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">{t("customer.service.paid_at", "Paid at")}</span>
                    <strong className="text-right text-slate-900 dark:text-white">{formatDateTime(existingApplication.paid_at)}</strong>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </section>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-5">

          <div className="grid gap-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.customer_details", "Customer Details")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("customer.service.customer_details_desc", "These fields are used as service contact details. Editing them here does not change your login account.")}
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label={t("customer.service.full_name", "Full name")} required>
                  <input className={inputClass()} value={form.customer_name} onChange={(event) => updateField("customer_name", event.target.value)} />
                </Field>
                <Field label={t("customer.service.email", "Email address")} required>
                  <input type="email" className={inputClass()} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
                </Field>
                <Field label={t("customer.service.phone", "Whatsapp phone number")} required>
                  <input
                    type="tel"
                    inputMode="tel"
                    className={inputClass()}
                    value={form.phone}
                    onChange={(event) => updateField("phone", event.target.value)}
                    placeholder={t("customer.service.phone_placeholder", "e.g. 08123456789")}
                  />
                </Field>
                <Field label={t("customer.service.service_type", "Service type")} required>
                  <Select value={form.customer_type} onChange={(event) => updateField("customer_type", event.target.value)}>
                    <option value="household">{t("customer.service.household_option", "Household")}</option>
                  </Select>
                </Field>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.pickup_location", "Pickup Location")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("customer.service.pickup_location_desc", "Choose the service area first, then use your current location to capture the pickup point. The detected address remains editable.")}
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label={t("customer.service.province", "Province")} required>
                  <input className={inputClass()} value={form.province} readOnly />
                </Field>
                <Field label={t("customer.service.city_regency", "City / Regency")} required>
                  <Select value={form.city_regency} onChange={(event) => updateField("city_regency", event.target.value)}>
                    {cityOptions.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("customer.service.district", "District")} required>
                  <Select value={form.district} onChange={(event) => updateField("district", event.target.value)}>
                    {districtOptions.map((district) => (
                      <option key={district} value={district}>{district}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("customer.service.village", "Village")}>
                  <input className={`${inputClass()} customer-service-compact-placeholder`} value={form.village} onChange={(event) => updateField("village", event.target.value)} placeholder={t("customer.service.village_placeholder", "e.g. Canggu")} />
                </Field>
                <Field label={t("customer.service.full_address", "Full address")} required full>
                  <textarea className={`${inputClass()} min-h-28 resize-y`} value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder={t("customer.service.full_address_placeholder", "Road name, neighbourhood, village, and nearby landmark")} />
                </Field>
                <Field label={t("customer.service.house_number", "House / building number")} required>
                  <input className={`${inputClass()} customer-service-compact-placeholder`} value={form.house_number} onChange={(event) => updateField("house_number", event.target.value)} placeholder={t("customer.service.house_number_placeholder", "e.g. No. 17 or Villa A3")} />
                </Field>
                <Field label={t("customer.service.address_note", "House identification / landmark")} required>
                  <input className={`${inputClass()} customer-service-compact-placeholder`} value={form.address_note} onChange={(event) => updateField("address_note", event.target.value)} placeholder={t("customer.service.address_note_placeholder", "e.g. blue gate beside the minimarket")} />
                </Field>
                <Field label={t("customer.service.waste_placement", "Waste placement instruction")} required full>
                  <textarea
                    className={`${inputClass()} min-h-24 resize-y`}
                    value={form.waste_placement_instruction}
                    onChange={(event) => updateField("waste_placement_instruction", event.target.value)}
                    placeholder={t("customer.service.waste_placement_placeholder", "e.g. place the bins to the left of the front gate")}
                  />
                </Field>
                <Field label={t("customer.service.pickup_point_photo", "Front-of-house / pickup-point photo")} required full>
                  <div className="grid gap-4 rounded-2xl border border-dashed border-teal-300 bg-teal-50/60 p-4 dark:border-teal-400/40 dark:bg-teal-500/8 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
                    <div>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={selectPickupPointPhoto}
                        className="block w-full text-sm font-semibold text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-teal-600 file:px-4 file:py-2.5 file:text-sm file:font-bold file:text-white hover:file:bg-teal-700 dark:text-slate-300"
                      />
                      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        {t("customer.service.pickup_point_photo_help", "Take a clear photo from the street showing the gate or pickup position. JPG, PNG, or WebP; maximum 10 MB.")}
                      </p>
                    </div>
                    {pickupPointPhotoPreview ? (
                      <img
                        src={pickupPointPhotoPreview}
                        alt={t("customer.service.pickup_point_photo_preview", "Pickup-point preview")}
                        className="h-32 w-full rounded-2xl border border-teal-200 object-cover shadow-sm"
                      />
                    ) : (
                      <div className="grid h-32 place-items-center rounded-2xl border border-teal-200 bg-white text-center text-xs font-semibold text-slate-400 dark:bg-slate-950">
                        {t("customer.service.pickup_point_photo_empty", "Photo preview")}
                      </div>
                    )}
                  </div>
                </Field>
                <div className="md:col-span-2">
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-white">
                        {t("customer.service.pickup_point", "Pickup point")} <span className="text-rose-500">*</span>
                      </p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {locationCaptured ? t("customer.service.pickup_point_captured", "Location captured for routing and pickup scheduling.") : t("customer.service.pickup_point_prompt", "Required: tap Use Current Location before continuing to payment.")}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button type="button" onClick={detectCurrentLocation} disabled={locationLoading} className="rounded-2xl border border-teal-500 px-5 py-3 text-sm font-bold text-teal-700 transition hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60 dark:text-teal-200 dark:hover:bg-teal-500/10">
                        {locationLoading ? t("customer.service.detecting", "Detecting...") : locationCaptured ? t("customer.service.update_location", "Update Location") : t("customer.service.use_current_location", "Use Current Location")}
                      </button>
                      {canUseTestLocation ? (
                        <button type="button" onClick={useBaliTestLocation} className="rounded-2xl border border-amber-400/70 px-5 py-3 text-sm font-bold text-amber-700 transition hover:bg-amber-50 dark:text-amber-200 dark:hover:bg-amber-400/10">
                          {t("customer.service.use_test_location", "Use Bali Test Location")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.service_package", "Service Package")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("customer.service.service_package_desc", "Packages follow the customer-facing ecoBali service list, then map into operational capacity for routing.")}
              </p>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {packageCatalog.map((packageItem) => {
                  const selected = selectedCodes.includes(packageItem.code)
                  return (
                    <button
                      key={packageItem.code}
                      type="button"
                      onClick={() => togglePackage(packageItem)}
                      data-selected={selected ? "true" : "false"}
                      className={`customer-service-package-card rounded-2xl border p-4 text-left transition ${
                        selected
                          ? "border-teal-500 bg-teal-600 text-white shadow-[0_18px_38px_rgba(13,148,136,0.2)] dark:border-teal-300/70 dark:bg-teal-500/22"
                          : "border-slate-200 bg-white hover:border-teal-300 dark:border-slate-700 dark:bg-slate-950/80 dark:hover:border-teal-400/70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className={`text-sm font-bold ${selected ? "text-white" : "text-slate-900 dark:text-white"}`}>{packageItem.title}</p>
                          <p className={`mt-1 text-xs font-semibold uppercase tracking-[0.14em] ${selected ? "text-teal-50" : "text-teal-700 dark:text-teal-300"}`}>{t("customer.service.waste_non_organic", "Non-organic")}</p>
                        </div>
                        <span className={`mt-1 h-4 w-4 rounded-full border ${selected ? "border-teal-100 bg-teal-200/70 shadow-[0_0_0_4px_rgba(255,255,255,0.16)]" : "border-slate-300 dark:border-slate-600"}`} />
                      </div>
                      <p className={`mt-3 text-sm ${selected ? "font-semibold text-teal-50/95" : "text-slate-500 dark:text-slate-400"}`}>{packageItem.subtitle}</p>
                      <div className={`mt-4 space-y-1 text-sm font-semibold ${selected ? "text-white" : "text-slate-700 dark:text-slate-200"}`}>
                        <p>{packageItem.price}</p>
                        <p>{packageItem.pickup}</p>
                      </div>
                      <p className={`mt-3 text-xs ${selected ? "font-semibold text-teal-50/90" : "text-slate-500 dark:text-slate-400"}`}>
                        {t("customer.service.pkg_load_auto", "Operational load is calculated automatically for route planning.")}
                      </p>
                      {packageItem.note ? <p className={`mt-2 text-xs font-semibold ${selected ? "text-amber-50" : "text-amber-600 dark:text-amber-300"}`}>{packageItem.note}</p> : null}
                    </button>
                  )
                })}
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {t("customer.service.preferred_days", "Preferred pickup day(s)")} <span className="text-rose-500">*</span>
                      </h3>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {t("customer.service.preferred_days_desc", "Select {count} day(s) based on the selected package frequency.", { count: requiredPickupDays })}
                      </p>
                    </div>
                    <span className="rounded-full border border-teal-300 px-3 py-1 text-xs font-bold text-teal-700 dark:border-teal-300/50 dark:text-teal-200">
                      {selectedPickupDays.length}/{requiredPickupDays}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {pickupDayOptions.map(([value, label]) => {
                      const checked = selectedPickupDays.includes(value)
                      const disabled = !checked && pickupDayLimitReached
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => togglePickupDay(value)}
                          disabled={disabled}
                          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                            checked
                              ? "border-teal-400 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-100"
                              : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                          }`}
                        >
                          <span className={`grid h-5 w-5 place-items-center rounded-md border text-xs ${checked ? "border-teal-500 bg-teal-500 text-white" : "border-slate-300 dark:border-slate-600"}`}>
                            {checked ? "✓" : ""}
                          </span>
                          {t(`customer.service.day_${value}`, label)}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <Field label={t("customer.service.pickup_frequency", "Pickup frequency")}>
                  <input className={inputClass()} value={t("customer.service.per_week", "{count}x / week", { count: form.frequency_per_week })} readOnly />
                </Field>
                <Field label={t("customer.service.subscription_duration", "Subscription duration")} required>
                  <Select value={form.subscription_duration_option} onChange={(event) => updateField("subscription_duration_option", event.target.value)}>
                    {subscriptionOptions.map(([value]) => (
                      <option key={value} value={value}>
                        {value === "custom" ? t("customer.service.duration_option_custom", "Custom duration") : t("customer.service.months", "{count} months", { count: value })}
                      </option>
                    ))}
                  </Select>
                </Field>
                {form.subscription_duration_option === "custom" ? (
                  <Field label={t("customer.service.custom_duration", "Custom duration in months")} required>
                    <input
                      type="number"
                      min="6"
                      max="36"
                      aria-invalid={customDurationInvalid}
                      className={`${inputClass()} ${customDurationInvalid ? inputErrorClass() : ""}`}
                      value={form.custom_subscription_months}
                      onChange={(event) => updateField("custom_subscription_months", event.target.value)}
                      placeholder={t("customer.service.custom_duration_placeholder", "Minimum 6 months")}
                    />
                    {customDurationInvalid ? (
                      <p className="mt-2 text-sm font-semibold text-rose-600 dark:text-rose-300">
                        {customDurationTouched
                          ? t("customer.service.custom_duration_error_touched", "Minimum subscription is 6 months and maximum custom duration is 36 months.")
                          : t("customer.service.custom_duration_error_empty", "Please enter a custom duration. Minimum subscription is 6 months.")}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        {t("customer.service.custom_duration_hint", "Custom duration must be between 6 and 36 months.")}
                      </p>
                    )}
                  </Field>
                ) : null}
                <Field label={t("customer.service.preferred_start_date", "Preferred start date")}>
                  <input type="date" className={inputClass()} value={form.preferred_start_date} onChange={(event) => updateField("preferred_start_date", event.target.value)} />
                </Field>
              </div>
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                <p className="font-bold text-slate-800 dark:text-white">{t("customer.service.package_rules", "Package rules")}</p>
                <div className="mt-2 grid gap-2 md:grid-cols-3">
                  <span>{t("customer.service.rule_min", "Minimum subscription: 6 months")}</span>
                  <span>{t("customer.service.rule_vat", "Price excludes 11% VAT")}</span>
                  <span>{t("customer.service.rule_scope", "Scope: household non-organic pickup")}</span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.payment_estimate", "Payment Estimate")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("customer.service.payment_estimate_desc", "Review your total before continuing to payment.")}
              </p>
              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900 dark:border-teal-400/20 dark:bg-teal-500/10 dark:text-teal-100 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold">{t("customer.service.payment_next_title", "Payment method on the next page")}</p>
                  <p className="mt-1 text-teal-700 dark:text-teal-200/80">
                    {t("customer.service.payment_next_desc", "Continue after submitting this form, then choose QRIS, virtual account, or another available method.")}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center justify-center rounded-xl border border-teal-300 bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-teal-700 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-100">
                  {t("customer.service.next_step", "Next step")}
                </span>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_0.8fr]">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70">
                  <div className="space-y-3 text-sm">
                    {selectedPackages.length ? selectedPackages.map((item) => (
                      <div key={item.code} className="flex items-center justify-between gap-4">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{item.title}</span>
                        <span className="text-slate-500 dark:text-slate-400">{t("customer.service.per_month", "{price} / month", { price: formatCurrency(item.priceIdr) })}</span>
                      </div>
                    )) : (
                      <p className="text-slate-500 dark:text-slate-400">{t("customer.service.select_package_hint", "Select a package to calculate payment.")}</p>
                    )}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-950/80">
                  <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between gap-4"><span>{t("customer.service.monthly_subtotal", "Monthly subtotal")}</span><strong>{formatCurrency(monthlySubtotal)}</strong></div>
                    <div className="flex justify-between gap-4"><span>{t("customer.service.duration", "Duration")}</span><strong>{t("customer.service.months", "{count} months", { count: subscriptionMonths })}</strong></div>
                    <div className="flex justify-between gap-4"><span>{t("customer.service.subtotal", "Subtotal")}</span><strong>{formatCurrency(subscriptionSubtotal)}</strong></div>
                    <div className="flex justify-between gap-4"><span>{t("customer.service.vat", "VAT 11%")}</span><strong>{formatCurrency(vatAmount)}</strong></div>
                    <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                      <div className="flex justify-between gap-4 text-base text-slate-950 dark:text-white">
                        <span className="font-bold">{t("customer.service.estimated_total", "Estimated total")}</span>
                        <strong>{formatCurrency(paymentTotal)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/70">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.additional_info", "Notes")}</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label={t("customer.service.other_notes", "Other notes")} full>
                  <textarea className={`${inputClass()} min-h-24 resize-y`} value={form.additional_note} onChange={(event) => updateField("additional_note", event.target.value)} />
                </Field>
              </div>
            </section>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("customer.service.submit_footer", "After submitting, you will continue to the payment page.")}
              </p>
              <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                {t("customer.payment.return_to_sm4ils_tab", "After completing payment, return to the SM4ILS tab.")}
              </p>
            </div>
            <button
              type="submit"
              disabled={!canSubmit || submitting || redirectingPayment}
              className="rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white shadow-[0_14px_30px_rgba(13,148,136,0.22)] transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none dark:bg-teal-500 dark:hover:bg-teal-400"
            >
              {submitting || redirectingPayment ? submittingLabel : submitButtonLabel}
            </button>
          </div>
        </form>
        )}
      </div>
    </main>
  )

  if (user) {
    return (
      <DriverLayout
        brand={t("customer.profile.brand", "Customer Portal")}
        accountLabel={t("customer.profile.account_label", "Waste Collection Customer")}
        menu={getCustomerMenu(t)}
        mobileTitle={t("customer.service.mobile_title", "Service Registration")}
        mobileSubtitle={t("customer.profile.account_label", "Waste Collection Customer")}
        shellClassName="customer-role-mobile-shell"
      >
        {content}
      </DriverLayout>
    )
  }

  return content
}
