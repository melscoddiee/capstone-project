export const DRIVER_FILE_LIMIT_MB = 2
export const DRIVER_FILE_LIMIT_BYTES = DRIVER_FILE_LIMIT_MB * 1024 * 1024

export const DRIVER_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp"
export const DRIVER_DOCUMENT_ACCEPT = ".jpg,.jpeg,.png,.pdf"

export const DRIVER_VEHICLE_TYPE_OPTIONS = [
  "Compactor Truck",
  "Dump Truck",
  "Pickup",
  "Box Truck",
  "Motorbike",
  "Van",
]

export const DRIVER_FUEL_TYPE_OPTIONS = ["Diesel", "Gasoline", "Electric", "Hybrid"]

export const DRIVER_CAPACITY_OPTIONS_BY_VEHICLE_TYPE = {
  Motorbike: ["10", "15", "20"],
  Pickup: ["80", "100", "120"],
  Van: ["100", "120", "140"],
  "Box Truck": ["120", "150", "180"],
  "Dump Truck": ["150", "180", "220"],
  "Compactor Truck": ["190", "220", "250"],
}

export const DRIVER_FUEL_EFFICIENCY_OPTIONS = {
  Motorbike: {
    Gasoline: ["35", "40", "45"],
    Electric: ["50", "60", "70"],
  },
  Pickup: {
    Gasoline: ["8", "10", "12"],
    Diesel: ["10", "12", "14"],
    Hybrid: ["12", "14", "16"],
    Electric: ["16", "18", "20"],
  },
  Van: {
    Gasoline: ["8", "10", "12"],
    Diesel: ["9", "11", "13"],
    Hybrid: ["12", "14", "16"],
    Electric: ["16", "18", "20"],
  },
  "Box Truck": {
    Diesel: ["6", "8", "10"],
    Gasoline: ["5", "7", "9"],
    Hybrid: ["8", "10", "12"],
    Electric: ["12", "14", "16"],
  },
  "Dump Truck": {
    Diesel: ["4", "5", "6"],
    Gasoline: ["4", "5", "6"],
    Hybrid: ["6", "7", "8"],
    Electric: ["8", "10", "12"],
  },
  "Compactor Truck": {
    Diesel: ["4", "6", "8"],
    Gasoline: ["4", "5", "6"],
    Hybrid: ["6", "8", "10"],
    Electric: ["8", "10", "12"],
  },
}

export const BALI_ADDRESS_TREE = {
  Denpasar: ["Denpasar Barat", "Denpasar Selatan", "Denpasar Timur", "Denpasar Utara"],
  Badung: ["Abiansemal", "Kuta", "Kuta Selatan", "Kuta Utara", "Mengwi", "Petang"],
  Gianyar: ["Blahbatuh", "Gianyar", "Payangan", "Sukawati", "Tampaksiring", "Tegallalang", "Ubud"],
  Tabanan: [
    "Baturiti",
    "Kediri",
    "Kerambitan",
    "Marga",
    "Penebel",
    "Pupuan",
    "Selemadeg",
    "Selemadeg Barat",
    "Selemadeg Timur",
    "Tabanan",
  ],
  Bangli: ["Bangli", "Kintamani", "Susut", "Tembuku"],
  Klungkung: ["Banjarangkan", "Dawan", "Klungkung", "Nusa Penida"],
  Karangasem: ["Abang", "Bebandem", "Karangasem", "Kubu", "Manggis", "Rendang", "Selat", "Sidemen"],
  Buleleng: ["Banjar", "Buleleng", "Busungbiu", "Gerokgak", "Kubutambahan", "Sawan", "Seririt", "Sukasada", "Tejakula"],
  Jembrana: ["Jembrana", "Melaya", "Mendoyo", "Negara", "Pekutatan"],
}

export function getBaliCityRegencyOptions() {
  return Object.keys(BALI_ADDRESS_TREE)
}

export function getBaliDistrictOptions(cityRegency) {
  return BALI_ADDRESS_TREE[cityRegency] || []
}

export function getCapacityOptionsByVehicleType(vehicleType) {
  return DRIVER_CAPACITY_OPTIONS_BY_VEHICLE_TYPE[vehicleType] || []
}

export function getFuelEfficiencyOptions(vehicleType, fuelType) {
  if (!vehicleType || !fuelType) return []
  return DRIVER_FUEL_EFFICIENCY_OPTIONS[vehicleType]?.[fuelType] || []
}

export function normalizePlateNumber(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s-]/g, "")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .trim()
}

export function buildDriverAddress({
  address_detail = "",
  address_district = "",
  address_city_regency = "",
  address_province = "Bali",
}) {
  return [address_detail, address_district, address_city_regency, address_province]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ")
}

export function formatFileSizeMegabytes(file) {
  if (!file?.size) return "0 MB"
  return `${(file.size / 1024 / 1024).toFixed(2)} MB`
}

export function validateDriverUploadFile(file, { label, accept = DRIVER_DOCUMENT_ACCEPT, t } = {}) {
  if (!file) return ""
  const translate = typeof t === "function"
    ? t
    : (_key, fallback, variables = {}) =>
        Object.entries(variables).reduce(
          (message, [name, value]) => message.replaceAll(`{${name}}`, String(value)),
          fallback
        )

  const allowedExtensions = accept
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)

  const fileName = String(file.name || "").toLowerCase()
  const matchesExtension = !allowedExtensions.length
    || allowedExtensions.some((extension) => fileName.endsWith(extension))

  if (!matchesExtension) {
    return translate(
      "validation.file_format",
      "{label} must use one of these formats: {formats}.",
      {
        label: label || "File",
        formats: allowedExtensions.join(", "),
      }
    )
  }

  if (file.size > DRIVER_FILE_LIMIT_BYTES) {
    return translate(
      "validation.file_size",
      "{label} maximum size is {max}MB. Current file is {size}.",
      {
        label: label || "File",
        max: DRIVER_FILE_LIMIT_MB,
        size: formatFileSizeMegabytes(file),
      }
    )
  }

  return ""
}
