import { supabase } from "./supabase"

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

function isBucketMissing(error) {
  const message = String(error?.message || "").toLowerCase()
  return message.includes("bucket not found") || message.includes("not found")
}

export async function uploadVendorDocumentToStorage(file, vendorId, documentType) {
  const filePath = buildVendorDocumentPath(vendorId, documentType, file)
  let bucketError = null

  for (const bucketName of VENDOR_DOCUMENT_BUCKETS) {
    const { error } = await supabase.storage.from(bucketName).upload(filePath, file, {
      cacheControl: "3600",
      contentType: file.type || undefined,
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
