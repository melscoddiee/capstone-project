import { supabase } from "./supabase"
import {
  LOW_EGRESS_IMAGE_MAX_DIMENSION,
  LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES,
  LOW_EGRESS_IMAGE_QUALITY,
} from "./egressMode"

const DEFAULT_DOCUMENT_BUCKET = "documents"
const LEGACY_VENDOR_BUCKET = "vendor-docs"

function getConfiguredVendorBucket() {
  return (
    import.meta.env.VITE_SUPABASE_VENDOR_DOCUMENT_BUCKET ||
    import.meta.env.VITE_SUPABASE_DOCUMENT_BUCKET ||
    DEFAULT_DOCUMENT_BUCKET
  ).trim()
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))]
}

export const VENDOR_DOCUMENT_BUCKETS = uniqueValues([
  getConfiguredVendorBucket(),
  DEFAULT_DOCUMENT_BUCKET,
  LEGACY_VENDOR_BUCKET,
])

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

  if (file.size <= LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES) {
    return file
  }

  const image = await loadImageElement(file)
  const scale = Math.min(1, LOW_EGRESS_IMAGE_MAX_DIMENSION / Math.max(image.width, image.height))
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

  if (!blob || blob.size >= file.size) {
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
      const { data } = supabase.storage.from(bucketName).getPublicUrl(filePath)
      return {
        bucketName,
        filePath,
        publicUrl: data.publicUrl,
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
      const { data } = supabase.storage.from(bucketName).getPublicUrl(filePath)
      return {
        bucketName,
        filePath,
        publicUrl: data.publicUrl,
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
