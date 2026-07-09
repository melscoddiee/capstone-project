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
import { customerMenu } from "./customerNavigation"

const CUSTOMER_TEST_SUPPORT_EMAIL = "customer-testing@wastecollection.test"

const initialForm = {
  customer_name: "",
  email: "",
  phone: "",
  customer_type: "household",
  business_name: "",
  province: "Bali",
  address: "",
  address_note: "",
  village: "",
  district: "Kuta Utara",
  city_regency: "Badung",
  service_area: "Kuta Utara",
  latitude: "",
  longitude: "",
  non_organic_package: "medium_40l",
  organic_package: "none",
  pickup_day: "monday",
  pickup_day_preferences: ["monday"],
  frequency_per_week: "1",
  subscription_duration_option: "6",
  subscription_months: "6",
  custom_subscription_months: "",
  preferred_start_date: "",
  referral_code: "",
  discovery_source: "website",
  tax_invoice_required: false,
  tax_information: "",
  interest_reason: "",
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
    code: "non_organic_30l",
    title: "Non-organic 30L",
    subtitle: "2 color-coded bins",
    price: "Rp 150.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "medium_40l",
    capacity: "1 set, size M",
    demand: 2,
    priceIdr: 150000,
    available: true,
  },
  {
    code: "non_organic_60l",
    title: "Non-organic 60L",
    subtitle: "2 color-coded bins",
    price: "Rp 175.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "large_120l",
    capacity: "1 set, size L",
    demand: 4,
    priceIdr: 175000,
    available: true,
  },
  {
    code: "non_organic_200l",
    title: "Non-organic 200L",
    subtitle: "2 color-coded bins",
    price: "Rp 295.000 / month",
    pickup: "1x / week",
    wasteType: "non_organic",
    formValue: "extra_large_200l",
    capacity: "1 set, size XL",
    demand: 12,
    priceIdr: 295000,
    available: true,
    note: "Bin price excluded",
  },
  {
    code: "organic_30l",
    title: "Organic 30L",
    subtitle: "Organic bucket",
    price: "Rp 150.000 / month",
    pickup: "3x / week",
    wasteType: "organic",
    formValue: "bucket_1",
    capacity: "Organic bucket",
    demand: "review",
    priceIdr: 150000,
    available: true,
  },
  {
    code: "organic_40l",
    title: "Organic 40L",
    subtitle: "Organic bucket",
    price: "Rp 300.000 / month",
    pickup: "3x / week",
    wasteType: "organic",
    formValue: "bucket_2",
    capacity: "Organic bucket",
    demand: "review",
    priceIdr: 300000,
    available: true,
  },
  {
    code: "organic_60l",
    title: "Organic 60L",
    subtitle: "Organic bucket",
    price: "Rp 450.000 / month",
    pickup: "3x / week",
    wasteType: "organic",
    formValue: "bucket_3",
    capacity: "Organic bucket",
    demand: "review",
    priceIdr: 450000,
    available: true,
  },
  {
    code: "organic_80l",
    title: "Organic 80L",
    subtitle: "Organic bucket",
    price: "Rp 600.000 / month",
    pickup: "3x / week",
    wasteType: "organic",
    formValue: "bucket_4",
    capacity: "Organic bucket",
    demand: "review",
    priceIdr: 600000,
    available: true,
  },
  {
    code: "organic_100l",
    title: "Organic 100L",
    subtitle: "Organic bucket",
    price: "Rp 750.000 / month",
    pickup: "3x / week",
    wasteType: "organic",
    formValue: "bucket_5",
    capacity: "Organic bucket",
    demand: "review",
    priceIdr: 750000,
    available: true,
  },
]

const subscriptionOptions = [
  ["6", "6 months"],
  ["9", "9 months"],
  ["12", "12 months"],
  ["custom", "Custom duration"],
]

const sourceOptions = [
  ["referral", "Referral"],
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["truck", "Waste collection truck"],
  ["school_poster", "Poster at school"],
  ["website", "Website"],
  ["event", "Event"],
  ["other", "Other"],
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

function isLocalTestingMode() {
  return import.meta.env.DEV || ["localhost", "127.0.0.1"].includes(window.location.hostname)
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
            aria-label="Close alert"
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
  const organic = packageCatalog.find((item) => item.wasteType === "organic" && item.formValue === form.organic_package)
  if (nonOrganic) codes.push(nonOrganic.code)
  if (organic) codes.push(organic.code)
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

function isOrganicEligible(form) {
  const village = String(form.village || "").trim().toLowerCase()
  const district = String(form.district || "").trim().toLowerCase()
  return village === "canggu" || district === "ubud"
}

function isBaliCoordinate(latitude, longitude) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -8.95 && lat <= -8.05 && lng >= 114.35 && lng <= 115.75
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
  const [error, setError] = useState("")
  const [result, setResult] = useState(null)
  const canUseTestLocation = isLocalTestingMode()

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
      form.phone.trim() &&
      form.address.trim() &&
      form.district.trim() &&
      form.city_regency.trim() &&
      form.latitude !== "" &&
      form.longitude !== "" &&
      isBaliCoordinate(form.latitude, form.longitude) &&
      form.pickup_day_preferences.length === Number(form.frequency_per_week) &&
      Number(form.subscription_months) >= 6 &&
      Number(form.subscription_months) <= 36 &&
      (form.non_organic_package !== "none" || form.organic_package !== "none") &&
      (form.customer_type !== "business" || form.business_name.trim()) &&
      (!form.tax_invoice_required || form.tax_information.trim())
    )
  }, [form])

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

      return { ...current, [name]: value }
    })
  }

  function togglePackage(packageItem) {
    setForm((current) => {
      if (packageItem.wasteType === "non_organic") {
        const isSelected = current.non_organic_package === packageItem.formValue
        const frequency = current.organic_package !== "none" ? "3" : "1"
        const pickupDays = normalizePickupDays(current.pickup_day_preferences, Number(frequency))
        return {
          ...current,
          non_organic_package: isSelected ? "none" : packageItem.formValue,
          frequency_per_week: frequency,
          pickup_day_preferences: pickupDays,
          pickup_day: pickupDays[0] || "monday",
        }
      }

      const isSelected = current.organic_package === packageItem.formValue
      const frequency = isSelected ? "1" : "3"
      const pickupDays = normalizePickupDays(current.pickup_day_preferences, Number(frequency))
      return {
        ...current,
        organic_package: isSelected ? "none" : packageItem.formValue,
        frequency_per_week: frequency,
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

  function useCurrentLocation() {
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
        setError(t("customer.service.err_geo_denied", "Unable to get your location. Please allow location access or complete the address manually."))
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
      const submitForm = { ...form }
      delete submitForm.province
      delete submitForm.subscription_duration_option
      delete submitForm.custom_subscription_months
      const payload = {
        ...submitForm,
        address: [form.address, form.address_note ? `Note: ${form.address_note}` : ""].filter(Boolean).join("\n"),
        service_area: form.service_area || form.district,
        pickup_day: form.pickup_day_preferences[0] || form.pickup_day,
        pickup_day_preferences: form.pickup_day_preferences,
        subscription_months: Number(form.subscription_months),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        frequency_per_week: Number(form.frequency_per_week),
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
  const selectedDemand = selectedPackages
    .filter((item) => item.wasteType === "non_organic" && Number.isFinite(item.demand))
    .reduce((total, item) => total + Number(item.demand), 0)
  const organicSelected = form.organic_package !== "none"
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
  const existingOrganicPlan = packageCatalog.find(
    (item) => item.wasteType === "organic" && item.formValue === existingApplication?.organic_package
  )
  const existingPlanNames = [existingNonOrganicPlan?.title, existingOrganicPlan?.title].filter(Boolean)
  const existingPickupDays = Array.isArray(existingApplication?.pickup_day_preferences) && existingApplication.pickup_day_preferences.length
    ? existingApplication.pickup_day_preferences
    : [existingApplication?.pickup_day].filter(Boolean)
  const formBlockers = [
    !form.customer_name.trim() ? "customer name missing" : "",
    !form.email.trim() ? "email missing" : "",
    !form.phone.trim() ? "phone missing" : "",
    !form.address.trim() ? "address missing" : "",
    !locationCaptured ? "valid Bali coordinates missing" : "",
    selectedPickupDays.length !== requiredPickupDays ? "pickup day count does not match frequency" : "",
    customDurationInvalid || subscriptionMonths < 6 || subscriptionMonths > 36 ? "subscription duration must be 6-36 months" : "",
    selectedPackages.length === 0 ? "no package selected" : "",
    form.customer_type === "business" && !form.business_name.trim() ? "business name missing" : "",
    form.tax_invoice_required && !form.tax_information.trim() ? "tax information missing" : "",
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
              {t("customer.service.redirect_desc", "You will be redirected to choose a payment method.")}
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
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{String(existingApplication.status || "-").replace(/_/g, " ")}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.card_payment", "Payment")}</p>
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{String(existingApplication.payment_status || "-").replace(/_/g, " ")}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t("customer.service.card_subscription", "Subscription")}</p>
                <p className="mt-2 text-lg font-bold capitalize text-slate-950 dark:text-white">{String(existingApplication.subscription_status || "-").replace(/_/g, " ")}</p>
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
                  <input className={inputClass()} value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
                </Field>
                <Field label={t("customer.service.customer_type", "Customer type")} required>
                  <Select value={form.customer_type} onChange={(event) => updateField("customer_type", event.target.value)}>
                    <option value="household">{t("customer.service.type_household", "Household")}</option>
                    <option value="business">{t("customer.service.type_business", "Business")}</option>
                  </Select>
                </Field>
                {form.customer_type === "business" ? (
                  <Field label={t("customer.service.business_name", "Business name")} required full>
                    <input className={inputClass()} value={form.business_name} onChange={(event) => updateField("business_name", event.target.value)} />
                  </Field>
                ) : null}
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
                  <input className={inputClass()} value={form.village} onChange={(event) => updateField("village", event.target.value)} placeholder={t("customer.service.village_placeholder", "Example: Canggu, Ubud, Jimbaran")} />
                </Field>
                <Field label={t("customer.service.full_address", "Full address")} required full>
                  <textarea className={`${inputClass()} min-h-28 resize-y`} value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder={t("customer.service.full_address_placeholder", "Road name, house number, building, landmark")} />
                </Field>
                <Field label={t("customer.service.address_note", "Address note")} full>
                  <input className={inputClass()} value={form.address_note} onChange={(event) => updateField("address_note", event.target.value)} placeholder={t("customer.service.address_note_placeholder", "Example: blue gate, first house from the corner")} />
                </Field>
                <div className="md:col-span-2">
                  <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/70 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-white">{t("customer.service.pickup_point", "Pickup point")}</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {locationCaptured ? t("customer.service.pickup_point_captured", "Location captured for routing and pickup scheduling.") : t("customer.service.pickup_point_prompt", "Use current location to capture the exact pickup point.")}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button type="button" onClick={useCurrentLocation} disabled={locationLoading} className="rounded-2xl border border-teal-500 px-5 py-3 text-sm font-bold text-teal-700 transition hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60 dark:text-teal-200 dark:hover:bg-teal-500/10">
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
                  const organicReview = packageItem.wasteType === "organic" && !isOrganicEligible(form)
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
                          <p className={`mt-1 text-xs font-semibold uppercase tracking-[0.14em] ${selected ? "text-teal-50" : "text-teal-700 dark:text-teal-300"}`}>{packageItem.wasteType === "organic" ? t("customer.service.waste_organic", "Organic") : t("customer.service.waste_non_organic", "Non-organic")}</p>
                        </div>
                        <span className={`mt-1 h-4 w-4 rounded-full border ${selected ? "border-teal-100 bg-teal-200/70 shadow-[0_0_0_4px_rgba(255,255,255,0.16)]" : "border-slate-300 dark:border-slate-600"}`} />
                      </div>
                      <p className={`mt-3 text-sm ${selected ? "font-semibold text-teal-50/95" : "text-slate-500 dark:text-slate-400"}`}>{packageItem.subtitle}</p>
                      <div className={`mt-4 space-y-1 text-sm font-semibold ${selected ? "text-white" : "text-slate-700 dark:text-slate-200"}`}>
                        <p>{packageItem.price}</p>
                        <p>{packageItem.pickup}</p>
                      </div>
                      <p className={`mt-3 text-xs ${selected ? "font-semibold text-teal-50/90" : "text-slate-500 dark:text-slate-400"}`}>
                        {packageItem.wasteType === "non_organic"
                          ? t("customer.service.pkg_demand", "{capacity} -> demand {demand}", { capacity: packageItem.capacity, demand: packageItem.demand })
                          : organicReview
                            ? t("customer.service.pkg_review_outside", "Operational review required outside Canggu/Ubud")
                            : t("customer.service.pkg_review_route", "Organic route review required")}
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
                <Field label={t("customer.service.discovery", "Where did you find us?")}>
                  <Select value={form.discovery_source || ""} onChange={(event) => updateField("discovery_source", event.target.value)}>
                    {sourceOptions.map(([value]) => <option key={value} value={value}>{t(`customer.service.src_${value}`, value)}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                <p className="font-bold text-slate-800 dark:text-white">{t("customer.service.package_rules", "Package rules")}</p>
                <div className="mt-2 grid gap-2 md:grid-cols-3">
                  <span>{t("customer.service.rule_min", "Minimum subscription: 6 months")}</span>
                  <span>{t("customer.service.rule_vat", "Price excludes 11% VAT")}</span>
                  <span>{selectedDemand ? t("customer.service.rule_demand", "Routing demand: {demand}", { demand: selectedDemand }) : t("customer.service.rule_organic_review", "Organic service needs review")}</span>
                </div>
                {organicSelected ? (
                  <p className="mt-3 text-amber-600 dark:text-amber-300">
                    {t("customer.service.organic_notice", "Organic service follows the website rule: currently available around Canggu and Ubud, so it will be reviewed before activation.")}
                  </p>
                ) : null}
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
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("customer.service.additional_info", "Additional Information")}</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label={t("customer.service.referral_code", "Referral code")}>
                  <input className={inputClass()} value={form.referral_code} onChange={(event) => updateField("referral_code", event.target.value)} />
                </Field>
                <Field label={t("customer.service.tax_invoice", "Tax invoice")}>
                  <div className="flex h-[46px] items-center gap-3 rounded-xl border border-slate-200 px-4 dark:border-white/10">
                    <input type="checkbox" checked={form.tax_invoice_required} onChange={(event) => updateField("tax_invoice_required", event.target.checked)} />
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("customer.service.tax_invoice_checkbox", "I need a tax invoice")}</span>
                  </div>
                </Field>
                {form.tax_invoice_required ? (
                  <Field label={t("customer.service.tax_information", "Tax information")} required full>
                    <textarea className={`${inputClass()} min-h-24 resize-y`} value={form.tax_information} onChange={(event) => updateField("tax_information", event.target.value)} />
                  </Field>
                ) : null}
                <Field label={t("customer.service.interest_reason", "Why are you interested?")} full>
                  <textarea className={`${inputClass()} min-h-24 resize-y`} value={form.interest_reason} onChange={(event) => updateField("interest_reason", event.target.value)} />
                </Field>
                <Field label={t("customer.service.other_notes", "Other notes")} full>
                  <textarea className={`${inputClass()} min-h-24 resize-y`} value={form.additional_note} onChange={(event) => updateField("additional_note", event.target.value)} />
                </Field>
              </div>
            </section>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-5 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("customer.service.submit_footer", "After submitting, you will continue to the payment page.")}
            </p>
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
        menu={customerMenu}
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
