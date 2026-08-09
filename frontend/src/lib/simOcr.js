import { createWorker, PSM } from "tesseract.js"

export function canRunSimOcr(source) {
  if (!source) return false
  if (source instanceof File) {
    return source.type.startsWith("image/")
  }
  const value = String(source).toLowerCase().split("?")[0]
  return !value.endsWith(".pdf")
}

async function createDetailedOcrSource(source) {
  const blob = source instanceof Blob
    ? source
    : await fetch(source).then((response) => {
        if (!response.ok) throw new Error("Dokumen SIM tidak dapat dibuka untuk preprocessing OCR.")
        return response.blob()
      })
  const bitmap = await createImageBitmap(blob)
  const targetWidth = Math.min(2400, Math.max(1600, bitmap.width * 3))
  const scale = targetWidth / bitmap.width
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d", { alpha: false })
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return canvas
}

export async function runSimOcr(source, onProgress) {
  if (!canRunSimOcr(source)) {
    throw new Error("OCR otomatis saat ini mendukung SIM berformat JPG, JPEG, PNG, atau WebP. PDF tetap dapat diverifikasi manual oleh admin.")
  }

  let pass = 0
  const worker = await createWorker("eng", undefined, {
    logger: (message) => {
      if (message.status !== "recognizing text") return
      const progress = Number(message.progress || 0)
      onProgress?.(Math.round(pass === 0 ? progress * 50 : 50 + progress * 50))
    },
  })

  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    const primary = await worker.recognize(source)
    let detail = null

    try {
      pass = 1
      const detailedSource = await createDetailedOcrSource(source)
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
      detail = await worker.recognize(detailedSource)
    } catch {
      // The primary pass remains usable when a browser cannot preprocess a
      // remote image because of CORS or bitmap support.
    }

    const primaryText = primary?.data?.text || ""
    const detailText = detail?.data?.text || ""
    const confidenceValues = [primary?.data?.confidence, detail?.data?.confidence]
      .map(Number)
      .filter(Number.isFinite)

    onProgress?.(100)
    return {
      raw_text: [primaryText, detailText].filter(Boolean).join("\nOCR DETAIL PASS\n"),
      confidence: confidenceValues.length ? Math.max(...confidenceValues) : 0,
    }
  } finally {
    await worker.terminate()
  }
}
