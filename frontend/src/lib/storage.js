import { supabase } from "./supabase"
import {
  LOW_EGRESS_IMAGE_MAX_DIMENSION,
  LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES,
  LOW_EGRESS_IMAGE_QUALITY,
} from "./egressMode"

const DEFAULT_DOCUMENT_BUCKET = "documents"
const LEGACY_VENDOR_BUCKET = "vendor-docs"
const STORAGE_SAFE_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png"])
const DEFAULT_SIGNED_URL_EXPIRES_SECONDS = Number(
  import.meta.env.VITE_DOCUMENT_SIGNED_URL_EXPIRES_SECONDS || 600
)

function getConfiguredVendorBucket() {
  return (
    import.meta.env.VITE_SUPABASE_VENDOR_DOCUMENT_BUCKET ||
    import.meta.env.VITE_SUPABASE_DOCUMENT_BUCKET ||
    DEFAULT_DOCUMENT_BUCKET
  ).trim()
}

function getConfiguredDocumentBucket() {
  return (import.meta.env.VITE_SUPABASE_DOCUMENT_BUCKET || DEFAULT_DOCUMENT_BUCKET).trim()
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))]
}

export const VENDOR_DOCUMENT_BUCKETS = uniqueValues([
  getConfiguredVendorBucket(),
  DEFAULT_DOCUMENT_BUCKET,
  LEGACY_VENDOR_BUCKET,
])

export function normalizeDocumentStorageReference(fileReference, defaultBucketName = DEFAULT_DOCUMENT_BUCKET) {
  if (!fileReference) {
    return { bucketName: defaultBucketName, filePath: "" }
  }

  let reference = String(fileReference).trim()

  if (reference.startsWith("storage://")) {
    reference = reference.slice("storage://".length)
  }

  try {
    const url = new URL(reference)
    const storageMarkers = [
      "/storage/v1/object/public/",
      "/storage/v1/object/sign/",
      "/storage/v1/object/authenticated/",
    ]
    const marker = storageMarkers.find((item) => url.pathname.includes(item))

    if (marker) {
      reference = url.pathname.slice(url.pathname.indexOf(marker) + marker.length)
    } else {
      reference = url.pathname.replace(/^\/+/, "")
    }
  } catch {
    reference = reference.replace(/^\/+/, "")
  }

  reference = decodeURIComponent(reference)
  const parts = reference.split("/").filter(Boolean)
  const firstPart = parts[0]
  const knownBuckets = uniqueValues([defaultBucketName, ...VENDOR_DOCUMENT_BUCKETS])
  const bucketName = knownBuckets.includes(firstPart) ? firstPart : defaultBucketName
  const filePath = knownBuckets.includes(firstPart) ? parts.slice(1).join("/") : parts.join("/")

  return { bucketName, filePath }
}

export function buildDocumentStorageReference(bucketName, filePath) {
  if (!filePath) return ""
  return bucketName && bucketName !== DEFAULT_DOCUMENT_BUCKET
    ? `${bucketName}/${filePath}`
    : filePath
}

export async function createSignedDocumentUrl(
  fileReference,
  {
    bucketName: fallbackBucketName = DEFAULT_DOCUMENT_BUCKET,
    expiresIn = DEFAULT_SIGNED_URL_EXPIRES_SECONDS,
  } = {}
) {
  const { bucketName, filePath } = normalizeDocumentStorageReference(fileReference, fallbackBucketName)

  if (!filePath) {
    return ""
  }

  const { data, error } = await supabase.storage
    .from(bucketName)
    .createSignedUrl(filePath, expiresIn)

  if (error) {
    throw new Error(error.message)
  }

  return data?.signedUrl || ""
}

export async function openSignedDocument(fileReference, options = {}) {
  const signedUrl = await createSignedDocumentUrl(fileReference, options)
  if (signedUrl) {
    window.open(signedUrl, "_blank", "noopener,noreferrer")
  }
  return signedUrl
}

export function buildVendorDocumentPath(vendorId, documentType, file) {
  const extension = file.name.includes(".") ? file.name.split(".").pop() : "bin"
  const safeType = String(documentType || "document")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const safeVendorId = String(vendorId || "vendor").replace(/[^a-zA-Z0-9-]/g, "")
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`

  return `vendor-documents/${safeVendorId}/${safeType}/${uniqueName}`
}

export function buildDriverRouteEvidencePath(routeId, category, file, stopId = "general") {
  const extension = file.name.includes(".") ? file.name.split(".").pop() : "jpg"
  const safeCategory = String(category || "route-proof")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const safeRouteId = String(routeId || "route").replace(/[^a-zA-Z0-9-]/g, "")
  const safeStopId = String(stopId || "general").replace(/[^a-zA-Z0-9-]/g, "")
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`

  return `driver-route-evidence/${safeRouteId}/${safeStopId}/${safeCategory}/${uniqueName}`
}

export function buildCustomerPickupPointPhotoPath(profileId, file) {
  const extension = file.name.includes(".") ? file.name.split(".").pop() : "jpg"
  const safeProfileId = String(profileId || "customer").replace(/[^a-zA-Z0-9-]/g, "")
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`

  return `profiles/${safeProfileId}/customer-pickup-points/${uniqueName}`
}

function isBucketMissing(error) {
  const message = String(error?.message || "").toLowerCase()
  return message.includes("bucket not found") || message.includes("not found")
}

function renameFileExtension(filename, extension) {
  const baseName = filename.includes(".") ? filename.slice(0, filename.lastIndexOf(".")) : filename
  return `${baseName}.${extension}`
}

async function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error("Failed to read image before upload."))
    }
    image.src = objectUrl
  })
}

export async function prepareFileForUpload(file) {
  if (!(file instanceof File) || !file.type.startsWith("image/")) {
    return file
  }

  const shouldConvertToJpeg = !STORAGE_SAFE_IMAGE_TYPES.has(file.type.toLowerCase())
  const shouldResize = file.size > LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES

  if (!shouldConvertToJpeg && !shouldResize) {
    return file
  }

  const image = await loadImageElement(file)
  const scale = shouldResize
    ? Math.min(1, LOW_EGRESS_IMAGE_MAX_DIMENSION / Math.max(image.width, image.height))
    : 1
  const targetWidth = Math.max(1, Math.round(image.width * scale))
  const targetHeight = Math.max(1, Math.round(image.height * scale))

  const canvas = document.createElement("canvas")
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext("2d")

  if (!context) {
    return file
  }

  context.drawImage(image, 0, 0, targetWidth, targetHeight)

  const outputType = "image/jpeg"
  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, outputType, LOW_EGRESS_IMAGE_QUALITY)
  })

  if (!blob) {
    return file
  }

  if (!shouldConvertToJpeg && blob.size >= file.size) {
    return file
  }

  return new File([blob], renameFileExtension(file.name, "jpg"), {
    type: outputType,
    lastModified: Date.now(),
  })
}

export async function uploadVendorDocumentToStorage(file, vendorId, documentType) {
  const preparedFile = await prepareFileForUpload(file)
  const filePath = buildVendorDocumentPath(vendorId, documentType, preparedFile)
  let bucketError = null

  for (const bucketName of VENDOR_DOCUMENT_BUCKETS) {
    const { error } = await supabase.storage.from(bucketName).upload(filePath, preparedFile, {
      cacheControl: "3600",
      contentType: preparedFile.type || undefined,
      upsert: false,
    })

    if (!error) {
      const signedUrl = await createSignedDocumentUrl(filePath, { bucketName })
      return {
        bucketName,
        filePath,
        storageReference: buildDocumentStorageReference(bucketName, filePath),
        signedUrl,
        publicUrl: signedUrl,
      }
    }

    if (!isBucketMissing(error)) {
      throw new Error(error.message)
    }

    bucketError = error
  }

  throw new Error(
    bucketError?.message ||
      `Document storage bucket is missing. Create a public "${DEFAULT_DOCUMENT_BUCKET}" bucket in Supabase Storage.`
  )
}

export async function uploadDriverRouteEvidenceToStorage(file, routeId, category, stopId) {
  const preparedFile = await prepareFileForUpload(file)
  const filePath = buildDriverRouteEvidencePath(routeId, category, preparedFile, stopId)
  let bucketError = null

  for (const bucketName of VENDOR_DOCUMENT_BUCKETS) {
    const { error } = await supabase.storage.from(bucketName).upload(filePath, preparedFile, {
      cacheControl: "3600",
      contentType: preparedFile.type || "image/jpeg",
      upsert: false,
    })

    if (!error) {
      const signedUrl = await createSignedDocumentUrl(filePath, { bucketName })
      return {
        bucketName,
        filePath,
        storageReference: buildDocumentStorageReference(bucketName, filePath),
        signedUrl,
        publicUrl: signedUrl,
      }
    }

    if (!isBucketMissing(error)) {
      throw new Error(error.message)
    }

    bucketError = error
  }

  throw new Error(
    bucketError?.message ||
      `Document storage bucket is missing. Create a public "${DEFAULT_DOCUMENT_BUCKET}" bucket in Supabase Storage.`
  )
}

export async function uploadCustomerPickupPointPhotoToStorage(file, profileId) {
  if (!profileId) {
    throw new Error("Customer account is required before uploading a pickup-point photo.")
  }

  const preparedFile = await prepareFileForUpload(file)
  const filePath = buildCustomerPickupPointPhotoPath(profileId, preparedFile)
  const bucketName = getConfiguredDocumentBucket()
  const { error } = await supabase.storage.from(bucketName).upload(filePath, preparedFile, {
    cacheControl: "3600",
    contentType: preparedFile.type || "image/jpeg",
    upsert: false,
  })

  if (error) {
    throw new Error(error.message)
  }

  const signedUrl = await createSignedDocumentUrl(filePath, { bucketName })
  return {
    bucketName,
    filePath,
    storageReference: buildDocumentStorageReference(bucketName, filePath),
    signedUrl,
    publicUrl: signedUrl,
  }
}
