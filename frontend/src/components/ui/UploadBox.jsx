import { useId, useMemo } from "react"

import DashboardIcon from "../layout/DashboardIcon"

function getPreviewUrl(file, previewUrl) {
  if (file?.type?.startsWith("image/")) {
    return URL.createObjectURL(file)
  }

  const previewPath = (() => {
    if (!previewUrl) return ""
    try {
      return new URL(previewUrl).pathname
    } catch {
      return String(previewUrl).split("?")[0]
    }
  })()

  if (previewPath && /\.(jpg|jpeg|png|webp)$/i.test(previewPath)) {
    return previewUrl
  }

  return ""
}

export default function UploadBox({
  label,
  onChange,
  file,
  previewUrl = "",
  accept = "",
  helperText = "JPG, PNG, PDF (Max. 2MB)",
  error = "",
  actionLabel = "Change File",
  emptyActionLabel = "Upload File",
  statusLabel = "",
  onOpen,
  required = false,
  requirementLabel = "",
}) {
  const inputId = useId()
  const imagePreviewUrl = useMemo(() => getPreviewUrl(file, previewUrl), [file, previewUrl])

  return (
    <div className={`rounded-[26px] border p-4 transition ${error ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-white"}`}>
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
        {imagePreviewUrl ? (
          <img src={imagePreviewUrl} alt={label} className="h-28 w-full object-cover" />
        ) : (
          <div className="flex h-28 items-center justify-center text-slate-300">
            <DashboardIcon name="file" className="h-10 w-10" />
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-slate-900">
            {label}
            {required ? <span className="text-rose-500"> *</span> : null}
          </p>
          {requirementLabel ? (
            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {requirementLabel}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-slate-400">{helperText}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label
          htmlFor={inputId}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-100"
        >
          <DashboardIcon name="upload" className="h-4 w-4" />
          {file || previewUrl ? actionLabel : emptyActionLabel}
        </label>
        {previewUrl && onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="text-sm font-semibold text-slate-500 transition hover:text-slate-700"
          >
            Open current
          </button>
        ) : null}
      </div>

      {statusLabel ? (
        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-emerald-700">
          <DashboardIcon name="check" className="h-4 w-4" />
          {statusLabel}
        </div>
      ) : null}

      {file ? <p className="mt-2 text-xs text-slate-500">{file.name}</p> : null}
      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}

      <input
        id={inputId}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(event) => onChange(event.target.files?.[0] || null)}
      />
    </div>
  )
}
