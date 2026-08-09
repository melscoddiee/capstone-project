import { useEffect, useMemo, useState } from "react"

import {
  getDriverCompetency,
  reviewDriverSim,
  saveAdminSimOcr,
  saveDriverCompetencyResult,
  scheduleDriverCompetencyTest,
} from "../../lib/adminApi"
import { canRunSimOcr, runSimOcr } from "../../lib/simOcr"
import DashboardIcon from "../layout/DashboardIcon"
import NoticeBanner from "../ui/NoticeBanner"

const SIM_CLASSES = ["SIM A", "SIM A UMUM", "SIM B1", "SIM B1 UMUM", "SIM B2", "SIM B2 UMUM"]
const PICKUP_COMPATIBLE_CLASSES = new Set(SIM_CLASSES)
const RESULT_OPTIONS = [
  { value: "passed", label: "Passed", help: "Driver lulus dan kompetensi berlaku sampai tanggal yang ditentukan." },
  { value: "retest_required", label: "Retest Required", help: "Driver perlu perbaikan dan harus mengikuti tes ulang." },
  { value: "failed", label: "Failed", help: "Driver belum memenuhi standar kompetensi kendaraan ini." },
]
const EMPTY_MANUAL_CHECKS = {
  document_is_sim: false,
  number_matches: false,
  class_matches: false,
  expiry_matches: false,
  sim_not_expired: false,
}
const MANUAL_CHECK_ITEMS = [
  { key: "document_is_sim", label: "Dokumen yang diunggah benar-benar SIM" },
  { key: "number_matches", label: "Nomor SIM sesuai dengan gambar" },
  { key: "class_matches", label: "Kelas SIM sesuai dengan gambar" },
  { key: "expiry_matches", label: "Tanggal kedaluwarsa sesuai dengan gambar" },
  { key: "sim_not_expired", label: "SIM masih aktif dan belum kedaluwarsa" },
]
const DECISION_OPTIONS = [
  { value: "valid", label: "Verify SIM", description: "Data cocok, dokumen benar, dan SIM masih berlaku.", tone: "emerald" },
  { value: "revision_needed", label: "Send Back", description: "Minta driver memperbaiki data atau mengunggah foto yang lebih jelas.", tone: "amber" },
  { value: "invalid", label: "Reject SIM", description: "Dokumen bukan SIM yang dapat diterima atau tidak dapat digunakan.", tone: "rose" },
]
const STATUS_LABELS = {
  pending: "Waiting for review",
  manual_review: "Waiting for review",
  valid: "Verified",
  revision_needed: "Revision needed",
  invalid: "Rejected",
  incompatible: "SIM incompatible",
  document_rejected: "OCR needs review",
}

function statusClass(status) {
  if (["valid", "passed", "eligible"].includes(status)) return "bg-emerald-100 text-emerald-700"
  if (["invalid", "failed", "suspended", "expired", "document_rejected", "incompatible"].includes(status)) return "bg-rose-100 text-rose-700"
  if (["scheduled", "completed"].includes(status)) return "bg-sky-100 text-sky-700"
  return "bg-amber-100 text-amber-800"
}

function StatusBadge({ value }) {
  const status = value || "pending"
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusClass(status)}`}>{STATUS_LABELS[status] || status.replaceAll("_", " ")}</span>
}

function Field({ label, children, help, required = false }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
        {label}{required ? <span className="ml-1 text-rose-500" aria-hidden="true">*</span> : null}
      </span>
      <div className="mt-2">{children}</div>
      {help ? <span className="mt-1 block text-xs leading-5 text-slate-500">{help}</span> : null}
    </label>
  )
}

const inputClass = "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"

function emptySimForm() {
  return { sim_number: "", sim_class: "", expiry_date: "", validation_notes: "" }
}

function formatVehicleType(value) {
  return String(value || "Vehicle").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function formatScheduleDateTime(value) {
  if (!value) return "Not set"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function DriverCompetencyPanel({ profileId, simDocumentUrl, simPreviewUrl, initialSummary, onUpdated, onAccountAction }) {
  const [summary, setSummary] = useState(initialSummary || null)
  const [simForm, setSimForm] = useState(emptySimForm)
  const [manualChecks, setManualChecks] = useState(EMPTY_MANUAL_CHECKS)
  const [finalDecision, setFinalDecision] = useState("")
  const [scheduleForm, setScheduleForm] = useState({
    vehicle_type: "pickup",
    scheduled_at: "",
    test_location: "",
    assessor_name: "",
    contact_phone: "",
    notes: "",
  })
  const [resultTestId, setResultTestId] = useState("")
  const [resultForm, setResultForm] = useState({ status: "passed", test_date: "", score: "", valid_until: "", notes: "" })
  const [busy, setBusy] = useState("")
  const [ocrProgress, setOcrProgress] = useState(0)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })

  const latestTests = useMemo(() => summary?.latest_tests || [], [summary?.latest_tests])
  const selectedTest = latestTests.find((item) => item.id === resultTestId) || latestTests[0] || null
  const savedScheduleTest = useMemo(
    () => latestTests.find((item) => item.scheduled_at || item.test_location || item.assessor_name || item.contact_phone || item.notes) || null,
    [latestTests]
  )
  const savedScheduleRows = useMemo(() => {
    if (!savedScheduleTest) return []
    return [
      { icon: "route", label: "Vehicle", value: formatVehicleType(savedScheduleTest.vehicle_type) },
      { icon: "calendar", label: "Date and time", value: formatScheduleDateTime(savedScheduleTest.scheduled_at) },
      { icon: "pin", label: "Location", value: savedScheduleTest.test_location || "Not set" },
      { icon: "user", label: "Assessor", value: savedScheduleTest.assessor_name || "Not set" },
      { icon: "phone", label: "Contact", value: savedScheduleTest.contact_phone || "Not set", href: savedScheduleTest.contact_phone ? `tel:${savedScheduleTest.contact_phone}` : "" },
    ]
  }, [savedScheduleTest])
  const ocrFieldsComplete = useMemo(
    () => [simForm.sim_number, simForm.sim_class, simForm.expiry_date].every((value) => String(value || "").trim()),
    [simForm.expiry_date, simForm.sim_class, simForm.sim_number]
  )
  const allManualChecksComplete = useMemo(
    () => MANUAL_CHECK_ITEMS.every((item) => manualChecks[item.key]),
    [manualChecks]
  )
  const todayIso = new Date().toISOString().slice(0, 10)
  const simIsExpired = Boolean(simForm.expiry_date && simForm.expiry_date < todayIso)
  const simIsIncompatible = Boolean(simForm.sim_class && !PICKUP_COMPATIBLE_CLASSES.has(simForm.sim_class))
  const simReadyForScheduling = Boolean(
    summary?.sim_verification?.validation_status === "valid"
    && summary?.sim_verification?.expiry_date
    && String(summary.sim_verification.expiry_date) >= todayIso
  )
  const decisionReady = Boolean(
    finalDecision
    && simForm.validation_notes.trim()
    && (
      finalDecision !== "valid"
      || (ocrFieldsComplete && allManualChecksComplete && !simIsExpired && !simIsIncompatible)
    )
  )
  const scheduleReady = useMemo(
    () => {
      const contactPhone = String(scheduleForm.contact_phone || "").trim()
      const contactDigitCount = contactPhone.replace(/\D/g, "").length
      const contactFormatValid = contactPhone.split("+").length <= 2
        && (!contactPhone.includes("+") || contactPhone.startsWith("+"))
      return String(scheduleForm.vehicle_type || "").trim().length >= 2
        && Boolean(String(scheduleForm.scheduled_at || "").trim())
        && String(scheduleForm.test_location || "").trim().length >= 3
        && String(scheduleForm.assessor_name || "").trim().length >= 2
        && String(scheduleForm.notes || "").trim().length >= 3
        && contactDigitCount >= 8
        && contactDigitCount <= 15
        && contactFormatValid
    },
    [scheduleForm]
  )

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const data = await getDriverCompetency(profileId)
        if (active) setSummary(data)
      } catch (error) {
        if (active) setFeedback({ tone: "error", message: error.message })
      }
    }
    if (profileId) void load()
    return () => { active = false }
  }, [profileId])

  useEffect(() => {
    const verification = summary?.sim_verification
    setSimForm({
      sim_number: verification?.sim_number || "",
      sim_class: verification?.sim_class || "",
      expiry_date: verification?.expiry_date || "",
      validation_notes: verification?.verified_at ? verification?.validation_notes || "" : "",
    })
    setManualChecks({ ...EMPTY_MANUAL_CHECKS, ...(verification?.manual_checks || {}) })
    setFinalDecision(
      ["valid", "invalid", "revision_needed"].includes(verification?.validation_status)
        ? verification.validation_status
        : ""
    )
    if (!resultTestId && latestTests[0]?.id) setResultTestId(latestTests[0].id)
  }, [latestTests, resultTestId, summary?.sim_verification])

  useEffect(() => {
    if (!selectedTest) return
    const savedStatus = selectedTest.status || selectedTest.effective_status
    const resultStatus = selectedTest.effective_status === "scheduled"
      ? "passed"
      : RESULT_OPTIONS.some((option) => option.value === savedStatus)
        ? savedStatus
        : "retest_required"
    setResultForm({
      status: resultStatus,
      test_date: selectedTest.test_date || "",
      score: selectedTest.score ?? "",
      valid_until: selectedTest.valid_until || "",
      notes: selectedTest.notes || "",
    })
  }, [selectedTest])

  const gateItems = useMemo(() => {
    const verification = summary?.sim_verification || {}
    const requirement = summary?.vehicle_requirements?.[0] || {}
    return [
      { label: "SIM uploaded", ready: Boolean(simDocumentUrl || summary?.sim_document_url) },
      { label: "SIM verified and not expired", ready: verification.validation_status === "valid" && Boolean(verification.expiry_date) },
      { label: `SIM compatible with ${requirement.vehicle_type || "company vehicle"}`, ready: Boolean(requirement.sim_compatible) },
      { label: `${requirement.vehicle_type || "Vehicle"} competency passed`, ready: requirement.competency_status === "passed" },
    ]
  }, [simDocumentUrl, summary])

  async function applySummary(nextSummary, message) {
    setSummary(nextSummary)
    setFeedback({ tone: "success", message })
    await onUpdated?.()
  }

  async function handleOcr() {
    if (!simPreviewUrl || !canRunSimOcr(simPreviewUrl)) {
      setFeedback({ tone: "info", message: "OCR otomatis memerlukan gambar SIM (JPG/PNG/WebP). Untuk PDF, isi hasil pemeriksaan secara manual." })
      return
    }
    setBusy("ocr")
    setOcrProgress(0)
    setFeedback({ tone: "", message: "" })
    try {
      const result = await runSimOcr(simPreviewUrl, setOcrProgress)
      const ocrRecord = await saveAdminSimOcr(profileId, { ...result, document_url: simDocumentUrl })
      const nextSummary = await getDriverCompetency(profileId)
      setSummary(nextSummary)
      if (ocrRecord?.ocr_status === "failed" || !ocrRecord?.document_likely_sim) {
        setFeedback({
          tone: "warning",
          message: "OCR tidak dapat membaca penanda SIM dengan yakin. Buka dokumen dan lanjutkan pemeriksaan manual; hasil OCR bukan keputusan akhir.",
        })
      } else if (ocrRecord?.ocr_status === "manual_review") {
        setFeedback({
          tone: "warning",
          message: "Dokumen menyerupai SIM, tetapi kelas atau masa berlakunya belum terbaca dengan yakin. Periksa secara manual.",
        })
      } else {
        setFeedback({ tone: "success", message: "OCR selesai. Periksa kembali hasil ekstraksi lalu berikan keputusan final admin." })
      }
    } catch (error) {
      setFeedback({ tone: "error", message: error.message || "OCR SIM gagal dijalankan." })
    } finally {
      setBusy("")
    }
  }

  async function handleSimReview(event) {
    event.preventDefault()
    if (!finalDecision) {
      setFeedback({ tone: "error", message: "Pilih keputusan akhir: Verify SIM, Send Back, atau Reject SIM." })
      return
    }
    if (!simForm.validation_notes.trim()) {
      setFeedback({ tone: "error", message: "Tuliskan catatan admin sebelum menyimpan keputusan." })
      return
    }
    if (finalDecision === "valid" && (!ocrFieldsComplete || !allManualChecksComplete || simIsExpired || simIsIncompatible)) {
      setFeedback({ tone: "error", message: simIsIncompatible ? `Kelas ${simForm.sim_class} tidak dapat digunakan untuk mengendarai pickup. Pilih kelas SIM yang sesuai.` : "Verify SIM memerlukan seluruh data dan checklist manual, serta SIM yang belum kedaluwarsa." })
      return
    }
    setBusy("sim")
    setFeedback({ tone: "", message: "" })
    try {
      const nextSummary = await reviewDriverSim(profileId, {
        ...simForm,
        sim_number: simForm.sim_number || null,
        sim_class: simForm.sim_class || null,
        expiry_date: simForm.expiry_date || null,
        validation_status: finalDecision,
        manual_checks: manualChecks,
      })
      setSummary(nextSummary)

      if (finalDecision === "revision_needed" && onAccountAction) {
        await onAccountAction({ role: "driver", action: "send_back", reason: simForm.validation_notes.trim() })
        setFeedback({ tone: "success", message: "SIM dikembalikan kepada driver beserta catatan revisi." })
      } else if (finalDecision === "invalid" && onAccountAction) {
        await onAccountAction({ role: "driver", action: "reject", reason: simForm.validation_notes.trim() })
        setFeedback({ tone: "success", message: "SIM ditolak dan alasan penolakan telah disimpan." })
      } else {
        await applySummary(nextSummary, "SIM berhasil diverifikasi secara manual oleh admin.")
      }
    } catch (error) {
      setFeedback({ tone: "error", message: error.message })
    } finally {
      setBusy("")
    }
  }

  async function handleSchedule(event) {
    event.preventDefault()
    if (!simReadyForScheduling) {
      setFeedback({ tone: "error", message: "Verifikasi SIM sebagai valid dan pastikan belum kedaluwarsa sebelum membuat jadwal tes." })
      return
    }
    if (!scheduleReady) {
      setFeedback({ tone: "error", message: "Lengkapi seluruh kolom jadwal dan masukkan nomor kontak yang valid." })
      return
    }
    setBusy("schedule")
    setFeedback({ tone: "", message: "" })
    try {
      const scheduledAt = new Date(scheduleForm.scheduled_at)
      if (Number.isNaN(scheduledAt.getTime())) {
        throw new Error("Pilih tanggal dan waktu tes yang valid.")
      }
      const nextSummary = await scheduleDriverCompetencyTest(profileId, {
        ...scheduleForm,
        scheduled_at: scheduledAt.toISOString(),
      })
      setScheduleForm((current) => ({
        ...current,
        scheduled_at: "",
        test_location: "",
        assessor_name: "",
        contact_phone: "",
        notes: "",
      }))
      await applySummary(nextSummary, "Jadwal tes tersimpan dan sekarang tampil di workspace onboarding driver.")
    } catch (error) {
      setFeedback({ tone: "error", message: error.message })
    } finally {
      setBusy("")
    }
  }

  async function handleResult(event) {
    event.preventDefault()
    if (!selectedTest) return
    setBusy("result")
    setFeedback({ tone: "", message: "" })
    try {
      const payload = {
        ...resultForm,
        score: resultForm.score === "" ? null : Number(resultForm.score),
        test_date: resultForm.test_date || null,
        valid_until: resultForm.status === "passed" ? resultForm.valid_until || null : null,
        evidence_urls: [],
      }
      const nextSummary = await saveDriverCompetencyResult(selectedTest.id, payload)
      await applySummary(nextSummary, "Hasil tes kompetensi berhasil disimpan.")
    } catch (error) {
      setFeedback({ tone: "error", message: error.message })
    } finally {
      setBusy("")
    }
  }

  return (
    <div className="space-y-6">
      {feedback.message ? <NoticeBanner tone={feedback.tone || "info"} message={feedback.message} /> : null}
      {summary?.sim_verification?.ocr_status === "failed" && !feedback.message ? (
        <NoticeBanner tone="warning" message="OCR terakhir tidak dapat membaca dokumen dengan yakin. Admin tetap dapat membuka SIM, mengisi data, dan mengambil keputusan manual." />
      ) : null}
      {(summary?.sim_verification?.ocr_status === "incompatible" || simIsIncompatible) && !feedback.message ? (
        <NoticeBanner tone="error" message={`Kelas SIM yang terdeteksi (${simForm.sim_class || summary?.sim_verification?.sim_class || "unknown"}) tidak dapat digunakan untuk mengendarai pickup. Kelas yang diterima: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, SIM B2, atau SIM B2 UMUM.`} />
      ) : null}

      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-600">Approval gate</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">Driver eligibility</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Driver hanya dapat disetujui dan ditugaskan jika SIM valid, cocok dengan kendaraan company, dan tes kendaraan tersebut lulus.</p>
          </div>
          <StatusBadge value={summary?.approval_ready ? "eligible" : "needs_action"} />
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {gateItems.map((item) => (
            <div key={item.label} className={`rounded-2xl border p-4 ${item.ready ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
              <div className="flex items-center gap-3">
                <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${item.ready ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  <DashboardIcon name={item.ready ? "check" : "clock"} className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold text-slate-800">{item.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="space-y-6">
        <form onSubmit={handleSimReview} className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">SIM verification</h2>
              <p className="mt-1 text-sm text-slate-500">OCR hanya membantu membaca. Keputusan tetap berdasarkan pemeriksaan manual admin.</p>
            </div>
            <StatusBadge value={summary?.sim_verification?.validation_status} />
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.9fr)_minmax(280px,0.95fr)] xl:items-start">
          <div className="rounded-3xl border border-sky-200 bg-sky-50/70 p-5 dark:border-sky-900 dark:bg-sky-950/30">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-sky-900 dark:text-sky-100">1. OCR Assistance</p>
                <p className="mt-1 text-xs leading-5 text-sky-800/80 dark:text-sky-200/80">Hasil OCR bukan keputusan valid. Cocokkan seluruh data dengan dokumen asli melalui View SIM.</p>
              </div>
              <StatusBadge value={summary?.sim_verification?.ocr_status || "pending"} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOcr}
                disabled={busy !== "" || !simDocumentUrl}
                aria-busy={busy === "ocr"}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-75"
              >
                {busy === "ocr" ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                ) : (
                  <DashboardIcon name="scan" className="h-4 w-4" />
                )}
                <span aria-live="polite">
                  {busy === "ocr" ? `Scanning SIM ${ocrProgress}%` : "Scan SIM with OCR"}
                </span>
              </button>
              {(simPreviewUrl || simDocumentUrl) ? (
                <a href={simPreviewUrl || simDocumentUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-200">
                  <DashboardIcon name="file" className="h-4 w-4" />
                  View SIM
                </a>
              ) : null}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="SIM number" help="Periksa dan koreksi jika hasil OCR tidak sesuai."><input className={inputClass} value={simForm.sim_number} onChange={(e) => setSimForm({ ...simForm, sim_number: e.target.value })} /></Field>
              <Field label="SIM class"><select className={inputClass} value={simForm.sim_class} onChange={(e) => setSimForm({ ...simForm, sim_class: e.target.value })}><option value="">Select class</option>{SIM_CLASSES.map((item) => <option key={item}>{item}</option>)}</select></Field>
              <Field label="Expiry date"><input type="date" className={inputClass} value={simForm.expiry_date} onChange={(e) => setSimForm({ ...simForm, expiry_date: e.target.value })} /></Field>
              <div className={`rounded-2xl border px-4 py-3 text-sm ${simIsExpired ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-600"}`}>
                <p className="font-semibold">Validity check</p>
                <p className="mt-1 text-xs leading-5">{simIsExpired ? "SIM sudah kedaluwarsa dan tidak dapat diverifikasi sebagai valid." : simForm.expiry_date ? "Tanggal masih aktif; admin tetap wajib mencocokkannya dengan gambar." : "Isi tanggal sesuai dokumen SIM."}</p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">2. Manual Verification</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Centang setelah admin membandingkan hasil OCR dengan gambar SIM asli.</p>
            <div className="mt-4 space-y-3">
              {MANUAL_CHECK_ITEMS.map((item) => {
                const disabled = item.key === "sim_not_expired" && simIsExpired
                return (
                  <label key={item.key} className={`flex items-start gap-3 rounded-2xl border px-4 py-3 transition ${manualChecks[item.key] ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"} ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(manualChecks[item.key])}
                      disabled={disabled}
                      onChange={(event) => setManualChecks((current) => ({ ...current, [item.key]: event.target.checked }))}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="text-sm font-medium leading-5 text-slate-700">{item.label}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">3. Final Decision</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Waiting for review berlaku otomatis sampai admin memilih salah satu keputusan berikut.</p>
            <div className="mt-4 grid gap-3">
              {DECISION_OPTIONS.map((option) => {
                const selected = finalDecision === option.value
                const verifyDisabled = option.value === "valid" && (simIsExpired || simIsIncompatible || !allManualChecksComplete || !ocrFieldsComplete)
                const toneClass = option.tone === "emerald"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : option.tone === "amber"
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-rose-300 bg-rose-50 text-rose-800"
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={verifyDisabled}
                    onClick={() => setFinalDecision(option.value)}
                    className={`rounded-2xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? `${toneClass} ring-2 ring-offset-2` : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}
                  >
                    <span className="block text-sm font-semibold">{option.label}</span>
                    <span className="mt-1 block text-xs leading-5 opacity-80">{option.description}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-4">
              <Field label="Admin notes" required help={finalDecision === "revision_needed" ? "Catatan ini akan ditampilkan kepada driver sebagai instruksi revisi." : "Tuliskan dasar keputusan pemeriksaan manual."}>
                <textarea required rows={3} className={inputClass} value={simForm.validation_notes} onChange={(e) => setSimForm({ ...simForm, validation_notes: e.target.value })} />
              </Field>
            </div>
            <button disabled={busy !== "" || !decisionReady} className="mt-5 min-h-11 rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50">
              {busy === "sim" ? "Saving..." : finalDecision === "valid" ? "Verify SIM" : finalDecision === "revision_needed" ? "Send Back to Driver" : finalDecision === "invalid" ? "Reject SIM" : "Select a decision"}
            </button>
          </div>
          </div>
        </form>

        <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Schedule competency test</h2>
          <p className="mt-1 text-sm text-slate-500">Jadwal langsung muncul di workspace onboarding driver sebelum approval, lalu tetap tersedia di Notifications setelah approval.</p>
          {savedScheduleTest ? (
            <div className="mt-5 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-emerald-900">Saved schedule</p>
                  <p className="mt-1 text-xs leading-5 text-emerald-800/80">Data jadwal terakhir sudah tersimpan dan tetap ditampilkan di workspace driver.</p>
                </div>
                <StatusBadge value={savedScheduleTest.effective_status || savedScheduleTest.status || "scheduled"} />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {savedScheduleRows.map((item) => {
                  const valueNode = item.href ? <a href={item.href} className="text-teal-700 hover:text-teal-600">{item.value}</a> : item.value
                  return (
                    <div key={item.label} className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-white/80 p-3">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                        <DashboardIcon name={item.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                        <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">{valueNode}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
              {savedScheduleTest.notes ? (
                <div className="mt-3 rounded-2xl border border-emerald-100 bg-white/80 p-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Instructions / notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{savedScheduleTest.notes}</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {!simReadyForScheduling ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Menu jadwal tes muncul setelah admin memilih Verify SIM.
            </div>
          ) : (
            <form onSubmit={handleSchedule}>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Vehicle type" required><select required className={inputClass} value={scheduleForm.vehicle_type} onChange={(e) => setScheduleForm({ ...scheduleForm, vehicle_type: e.target.value })}><option value="pickup">Pickup</option><option value="van">Van</option><option value="truck">Truck</option><option value="box_truck">Box Truck</option><option value="dump_truck">Dump Truck</option></select></Field>
                <Field label="Date and time" required><input required type="datetime-local" className={inputClass} value={scheduleForm.scheduled_at} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduled_at: e.target.value })} /></Field>
                <Field label="Test location" required><input required className={inputClass} value={scheduleForm.test_location} onChange={(e) => setScheduleForm({ ...scheduleForm, test_location: e.target.value })} /></Field>
                <Field label="Assessor name" required><input required className={inputClass} value={scheduleForm.assessor_name} onChange={(e) => setScheduleForm({ ...scheduleForm, assessor_name: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Field label="Contact phone" required help="Masukkan 8-15 digit. Nomor ini ditampilkan kepada driver untuk pertanyaan jadwal atau persyaratan tes."><input required type="tel" inputMode="tel" maxLength={30} placeholder="Contoh: +62 812-3456-7890" className={inputClass} value={scheduleForm.contact_phone} onChange={(e) => setScheduleForm({ ...scheduleForm, contact_phone: e.target.value.replace(/[^\d+()\- ]/g, "") })} /></Field></div>
                <div className="sm:col-span-2"><Field label="Instructions / notes" required><textarea required rows={3} className={inputClass} value={scheduleForm.notes} onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })} /></Field></div>
              </div>
              <button disabled={busy !== "" || !scheduleReady} className="mt-5 min-h-11 rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50">{busy === "schedule" ? "Scheduling..." : savedScheduleTest ? "Schedule another test" : "Schedule test"}</button>
            </form>
          )}
        </section>

      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div><h2 className="text-xl font-semibold text-slate-900 dark:text-white">Competency test result</h2><p className="mt-1 text-sm text-slate-500">Simpan nilai dan masa berlaku untuk tes yang dipilih.</p></div>
          {latestTests.length ? <select className={`${inputClass} md:max-w-sm`} value={selectedTest?.id || ""} onChange={(e) => setResultTestId(e.target.value)}>{latestTests.map((test) => <option key={test.id} value={test.id}>{test.vehicle_type.replaceAll("_", " ")} · {test.effective_status}</option>)}</select> : null}
        </div>
        {!selectedTest ? <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">Belum ada tes. Verifikasi SIM lalu buat jadwal tes pertama.</div> : (
          <form onSubmit={handleResult} className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Result" help={RESULT_OPTIONS.find((option) => option.value === resultForm.status)?.help}><select className={inputClass} value={resultForm.status} onChange={(e) => setResultForm({ ...resultForm, status: e.target.value })}>{RESULT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
            <Field label="Test date"><input type="date" className={inputClass} value={resultForm.test_date} onChange={(e) => setResultForm({ ...resultForm, test_date: e.target.value })} /></Field>
            <Field label="Score (0–100)"><input type="number" min="0" max="100" className={inputClass} value={resultForm.score} onChange={(e) => setResultForm({ ...resultForm, score: e.target.value })} /></Field>
            <Field label="Valid until" help={resultForm.status === "passed" ? "Required when passed" : "Not needed for this result"}><input type="date" disabled={resultForm.status !== "passed"} className={inputClass} value={resultForm.status === "passed" ? resultForm.valid_until : ""} onChange={(e) => setResultForm({ ...resultForm, valid_until: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Result notes"><textarea rows={3} className={inputClass} value={resultForm.notes} onChange={(e) => setResultForm({ ...resultForm, notes: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><button disabled={busy !== ""} className="min-h-11 w-full rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">{busy === "result" ? "Saving..." : "Save result"}</button></div>
          </form>
        )}
      </section>
        </div>
      </div>
    </div>
  )
}
