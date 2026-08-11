import { useCallback, useEffect, useMemo, useState } from "react"

import {
  getDriverCompetency,
  reviewDriverSim,
  saveAdminSimOcr,
  saveDriverCompetencyResult,
  scheduleDriverCompetencyTest,
} from "../../lib/adminApi"
import { canRunSimOcr, runSimOcr } from "../../lib/simOcr"
import { usePreferences } from "../../hooks/usePreferences"
import DashboardIcon from "../layout/DashboardIcon"
import NoticeBanner from "../ui/NoticeBanner"

const SIM_CLASSES = ["SIM A", "SIM A UMUM", "SIM B1", "SIM B1 UMUM", "SIM B2", "SIM B2 UMUM"]
const PICKUP_COMPATIBLE_CLASSES = new Set(SIM_CLASSES)
const EMPTY_MANUAL_CHECKS = {
  document_is_sim: false,
  number_matches: false,
  class_matches: false,
  expiry_matches: false,
  sim_not_expired: false,
}
function statusClass(status) {
  if (["valid", "passed", "eligible"].includes(status)) return "bg-emerald-100 text-emerald-700"
  if (["invalid", "failed", "suspended", "expired", "document_rejected", "incompatible"].includes(status)) return "bg-rose-100 text-rose-700"
  if (["scheduled", "completed"].includes(status)) return "bg-sky-100 text-sky-700"
  return "bg-amber-100 text-amber-800"
}

function StatusBadge({ value, labels }) {
  const status = value || "pending"
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusClass(status)}`}>{labels[status] || status.replaceAll("_", " ")}</span>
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

function formatVehicleType(value, language) {
  const vehicleTypes = language === "id"
    ? { pickup: "Pickup", van: "Van", truck: "Truk", box_truck: "Truk Boks", dump_truck: "Truk Jungkit" }
    : { pickup: "Pickup", van: "Van", truck: "Truck", box_truck: "Box Truck", dump_truck: "Dump Truck" }
  return vehicleTypes[value] || String(value || (language === "id" ? "Kendaraan" : "Vehicle")).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function formatScheduleDateTime(value, language) {
  if (!value) return language === "id" ? "Belum diatur" : "Not set"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString(language === "id" ? "id-ID" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function DriverCompetencyPanel({ profileId, simDocumentUrl, simPreviewUrl, initialSummary, onUpdated, onAccountAction }) {
  const { language } = usePreferences()
  const isIndonesian = language === "id"
  const l = useCallback((english, indonesian) => isIndonesian ? indonesian : english, [isIndonesian])
  const resultOptions = useMemo(() => [
    { value: "passed", label: l("Passed", "Lulus"), help: l("The driver passed and the competency remains valid until the specified date.", "Driver lulus dan kompetensi berlaku sampai tanggal yang ditentukan.") },
    { value: "retest_required", label: l("Retest Required", "Perlu Tes Ulang"), help: l("The driver needs improvement and must take another test.", "Driver perlu perbaikan dan harus mengikuti tes ulang.") },
    { value: "failed", label: l("Failed", "Tidak Lulus"), help: l("The driver has not met the competency standard for this vehicle.", "Driver belum memenuhi standar kompetensi kendaraan ini.") },
  ], [l])
  const manualCheckItems = useMemo(() => [
    { key: "document_is_sim", label: l("The uploaded document is a driving licence (SIM)", "Dokumen yang diunggah benar-benar SIM") },
    { key: "number_matches", label: l("The SIM number matches the image", "Nomor SIM sesuai dengan gambar") },
    { key: "class_matches", label: l("The SIM class matches the image", "Kelas SIM sesuai dengan gambar") },
    { key: "expiry_matches", label: l("The expiry date matches the image", "Tanggal kedaluwarsa sesuai dengan gambar") },
    { key: "sim_not_expired", label: l("The SIM is active and has not expired", "SIM masih aktif dan belum kedaluwarsa") },
  ], [l])
  const decisionOptions = useMemo(() => [
    { value: "valid", label: l("Verify SIM", "Verifikasi SIM"), description: l("The data matches, the document is genuine, and the SIM is still valid.", "Data cocok, dokumen benar, dan SIM masih berlaku."), tone: "emerald" },
    { value: "revision_needed", label: l("Send Back", "Kembalikan"), description: l("Ask the driver to correct the data or upload a clearer photo.", "Minta driver memperbaiki data atau mengunggah foto yang lebih jelas."), tone: "amber" },
    { value: "invalid", label: l("Reject SIM", "Tolak SIM"), description: l("The document is not an acceptable SIM or cannot be used.", "Dokumen bukan SIM yang dapat diterima atau tidak dapat digunakan."), tone: "rose" },
  ], [l])
  const statusLabels = useMemo(() => ({
    pending: l("Waiting for review", "Menunggu peninjauan"),
    manual_review: l("Waiting for review", "Menunggu peninjauan"),
    valid: l("Verified", "Terverifikasi"),
    revision_needed: l("Revision needed", "Perlu revisi"),
    invalid: l("Rejected", "Ditolak"),
    incompatible: l("SIM incompatible", "SIM tidak sesuai"),
    document_rejected: l("OCR needs review", "OCR perlu ditinjau"),
    eligible: l("Eligible", "Memenuhi syarat"),
    needs_action: l("Needs action", "Perlu tindakan"),
    scheduled: l("Scheduled", "Terjadwal"),
    completed: l("Completed", "Selesai"),
    passed: l("Passed", "Lulus"),
    failed: l("Failed", "Tidak lulus"),
    expired: l("Expired", "Kedaluwarsa"),
    not_scheduled: l("Not scheduled", "Belum dijadwalkan"),
    retest_required: l("Retest required", "Perlu tes ulang"),
  }), [l])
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
      { icon: "route", label: l("Vehicle", "Kendaraan"), value: formatVehicleType(savedScheduleTest.vehicle_type, language) },
      { icon: "calendar", label: l("Date and time", "Tanggal dan waktu"), value: formatScheduleDateTime(savedScheduleTest.scheduled_at, language) },
      { icon: "pin", label: l("Location", "Lokasi"), value: savedScheduleTest.test_location || l("Not set", "Belum diatur") },
      { icon: "user", label: l("Assessor", "Penilai"), value: savedScheduleTest.assessor_name || l("Not set", "Belum diatur") },
      { icon: "phone", label: l("Contact", "Kontak"), value: savedScheduleTest.contact_phone || l("Not set", "Belum diatur"), href: savedScheduleTest.contact_phone ? `tel:${savedScheduleTest.contact_phone}` : "" },
    ]
  }, [l, language, savedScheduleTest])
  const ocrFieldsComplete = useMemo(
    () => [simForm.sim_number, simForm.sim_class, simForm.expiry_date].every((value) => String(value || "").trim()),
    [simForm.expiry_date, simForm.sim_class, simForm.sim_number]
  )
  const allManualChecksComplete = useMemo(
    () => manualCheckItems.every((item) => manualChecks[item.key]),
    [manualChecks, manualCheckItems]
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
      : resultOptions.some((option) => option.value === savedStatus)
        ? savedStatus
        : "retest_required"
    setResultForm({
      status: resultStatus,
      test_date: selectedTest.test_date || "",
      score: selectedTest.score ?? "",
      valid_until: selectedTest.valid_until || "",
      notes: selectedTest.notes || "",
    })
  }, [resultOptions, selectedTest])

  const gateItems = useMemo(() => {
    const verification = summary?.sim_verification || {}
    const requirement = summary?.vehicle_requirements?.[0] || {}
    const vehicle = formatVehicleType(requirement.vehicle_type, language)
    return [
      { label: l("SIM uploaded", "SIM diunggah"), ready: Boolean(simDocumentUrl || summary?.sim_document_url) },
      { label: l("SIM verified and not expired", "SIM terverifikasi dan belum kedaluwarsa"), ready: verification.validation_status === "valid" && Boolean(verification.expiry_date) },
      { label: l(`SIM compatible with ${vehicle}`, `SIM sesuai untuk ${vehicle}`), ready: Boolean(requirement.sim_compatible) },
      { label: l(`${vehicle} competency passed`, `Kompetensi ${vehicle} lulus`), ready: requirement.competency_status === "passed" },
    ]
  }, [l, language, simDocumentUrl, summary])

  async function applySummary(nextSummary, message) {
    setSummary(nextSummary)
    setFeedback({ tone: "success", message })
    await onUpdated?.()
  }

  async function handleOcr() {
    if (!simPreviewUrl || !canRunSimOcr(simPreviewUrl)) {
      setFeedback({ tone: "info", message: l("Automatic OCR requires a SIM image (JPG/PNG/WebP). For PDF files, enter the inspection results manually.", "OCR otomatis memerlukan gambar SIM (JPG/PNG/WebP). Untuk PDF, isi hasil pemeriksaan secara manual.") })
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
          message: l("OCR could not identify the SIM with confidence. Open the document and continue the manual inspection; OCR is not the final decision.", "OCR tidak dapat membaca penanda SIM dengan yakin. Buka dokumen dan lanjutkan pemeriksaan manual; hasil OCR bukan keputusan akhir."),
        })
      } else if (ocrRecord?.ocr_status === "manual_review") {
        setFeedback({
          tone: "warning",
          message: l("The document appears to be a SIM, but its class or expiry date could not be read confidently. Check it manually.", "Dokumen menyerupai SIM, tetapi kelas atau masa berlakunya belum terbaca dengan yakin. Periksa secara manual."),
        })
      } else {
        setFeedback({ tone: "success", message: l("OCR complete. Review the extracted data, then provide the admin's final decision.", "OCR selesai. Periksa kembali hasil ekstraksi lalu berikan keputusan final admin.") })
      }
    } catch (error) {
      setFeedback({ tone: "error", message: error.message || l("SIM OCR could not be run.", "OCR SIM gagal dijalankan.") })
    } finally {
      setBusy("")
    }
  }

  async function handleSimReview(event) {
    event.preventDefault()
    if (!finalDecision) {
      setFeedback({ tone: "error", message: l("Select a final decision: Verify SIM, Send Back, or Reject SIM.", "Pilih keputusan akhir: Verifikasi SIM, Kembalikan, atau Tolak SIM.") })
      return
    }
    if (!simForm.validation_notes.trim()) {
      setFeedback({ tone: "error", message: l("Enter an admin note before saving the decision.", "Tuliskan catatan admin sebelum menyimpan keputusan.") })
      return
    }
    if (finalDecision === "valid" && (!ocrFieldsComplete || !allManualChecksComplete || simIsExpired || simIsIncompatible)) {
      setFeedback({ tone: "error", message: simIsIncompatible ? l(`Class ${simForm.sim_class} cannot be used to drive a pickup. Select a compatible SIM class.`, `Kelas ${simForm.sim_class} tidak dapat digunakan untuk mengendarai pickup. Pilih kelas SIM yang sesuai.`) : l("Verifying a SIM requires all data and manual checks to be complete, and the SIM must not be expired.", "Verifikasi SIM memerlukan seluruh data dan checklist manual, serta SIM yang belum kedaluwarsa.") })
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
        setFeedback({ tone: "success", message: l("The SIM was sent back to the driver with the revision note.", "SIM dikembalikan kepada driver beserta catatan revisi.") })
      } else if (finalDecision === "invalid" && onAccountAction) {
        await onAccountAction({ role: "driver", action: "reject", reason: simForm.validation_notes.trim() })
        setFeedback({ tone: "success", message: l("The SIM was rejected and the reason has been saved.", "SIM ditolak dan alasan penolakan telah disimpan.") })
      } else {
        await applySummary(nextSummary, l("The SIM was successfully verified manually by the admin.", "SIM berhasil diverifikasi secara manual oleh admin."))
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
      setFeedback({ tone: "error", message: l("Verify the SIM as valid and make sure it has not expired before scheduling a test.", "Verifikasi SIM sebagai valid dan pastikan belum kedaluwarsa sebelum membuat jadwal tes.") })
      return
    }
    if (!scheduleReady) {
      setFeedback({ tone: "error", message: l("Complete every schedule field and enter a valid contact number.", "Lengkapi seluruh kolom jadwal dan masukkan nomor kontak yang valid.") })
      return
    }
    setBusy("schedule")
    setFeedback({ tone: "", message: "" })
    try {
      const scheduledAt = new Date(scheduleForm.scheduled_at)
      if (Number.isNaN(scheduledAt.getTime())) {
        throw new Error(l("Select a valid test date and time.", "Pilih tanggal dan waktu tes yang valid."))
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
      await applySummary(nextSummary, l("The test schedule was saved and is now shown in the driver's onboarding workspace.", "Jadwal tes tersimpan dan sekarang tampil di workspace onboarding driver."))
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
      await applySummary(nextSummary, l("The competency test result was saved.", "Hasil tes kompetensi berhasil disimpan."))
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
        <NoticeBanner tone="warning" message={l("The latest OCR could not read the document confidently. The admin can still open the SIM, enter the data, and make a manual decision.", "OCR terakhir tidak dapat membaca dokumen dengan yakin. Admin tetap dapat membuka SIM, mengisi data, dan mengambil keputusan manual.")} />
      ) : null}
      {(summary?.sim_verification?.ocr_status === "incompatible" || simIsIncompatible) && !feedback.message ? (
        <NoticeBanner tone="error" message={l(`The detected SIM class (${simForm.sim_class || summary?.sim_verification?.sim_class || "unknown"}) cannot be used to drive a pickup. Accepted classes: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, SIM B2, or SIM B2 UMUM.`, `Kelas SIM yang terdeteksi (${simForm.sim_class || summary?.sim_verification?.sim_class || "tidak diketahui"}) tidak dapat digunakan untuk mengendarai pickup. Kelas yang diterima: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, SIM B2, atau SIM B2 UMUM.`)} />
      ) : null}

      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-600">{l("Approval gate", "Syarat persetujuan")}</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{l("Driver eligibility", "Kelayakan driver")}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{l("A driver can only be approved and assigned when the SIM is valid, compatible with the company vehicle, and the relevant vehicle test has been passed.", "Driver hanya dapat disetujui dan ditugaskan jika SIM valid, cocok dengan kendaraan perusahaan, dan tes kendaraan tersebut lulus.")}</p>
          </div>
          <StatusBadge value={summary?.approval_ready ? "eligible" : "needs_action"} labels={statusLabels} />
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
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{l("SIM verification", "Verifikasi SIM")}</h2>
              <p className="mt-1 text-sm text-slate-500">{l("OCR only assists with reading. The decision must still be based on the admin's manual inspection.", "OCR hanya membantu membaca. Keputusan tetap berdasarkan pemeriksaan manual admin.")}</p>
            </div>
            <StatusBadge value={summary?.sim_verification?.validation_status} labels={statusLabels} />
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.9fr)_minmax(280px,0.95fr)] xl:items-start">
          <div className="rounded-3xl border border-sky-200 bg-sky-50/70 p-5 dark:border-sky-900 dark:bg-sky-950/30">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-sky-900 dark:text-sky-100">{l("1. OCR Assistance", "1. Bantuan OCR")}</p>
                <p className="mt-1 text-xs leading-5 text-sky-800/80 dark:text-sky-200/80">{l("OCR results are not a validity decision. Compare all data with the original document using View SIM.", "Hasil OCR bukan keputusan valid. Cocokkan seluruh data dengan dokumen asli melalui Lihat SIM.")}</p>
              </div>
              <StatusBadge value={summary?.sim_verification?.ocr_status || "pending"} labels={statusLabels} />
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
                  {busy === "ocr" ? l(`Scanning SIM ${ocrProgress}%`, `Memindai SIM ${ocrProgress}%`) : l("Scan SIM with OCR", "Pindai SIM dengan OCR")}
                </span>
              </button>
              {(simPreviewUrl || simDocumentUrl) ? (
                <a href={simPreviewUrl || simDocumentUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-200">
                  <DashboardIcon name="file" className="h-4 w-4" />
                  {l("View SIM", "Lihat SIM")}
                </a>
              ) : null}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label={l("SIM number", "Nomor SIM")} help={l("Check and correct it if the OCR result is inaccurate.", "Periksa dan koreksi jika hasil OCR tidak sesuai.")}><input className={inputClass} value={simForm.sim_number} onChange={(e) => setSimForm({ ...simForm, sim_number: e.target.value })} /></Field>
              <Field label={l("SIM class", "Kelas SIM")}><select className={inputClass} value={simForm.sim_class} onChange={(e) => setSimForm({ ...simForm, sim_class: e.target.value })}><option value="">{l("Select class", "Pilih kelas")}</option>{SIM_CLASSES.map((item) => <option key={item}>{item}</option>)}</select></Field>
              <Field label={l("Expiry date", "Tanggal kedaluwarsa")}><input type="date" className={inputClass} value={simForm.expiry_date} onChange={(e) => setSimForm({ ...simForm, expiry_date: e.target.value })} /></Field>
              <div className={`rounded-2xl border px-4 py-3 text-sm ${simIsExpired ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-600"}`}>
                <p className="font-semibold">{l("Validity check", "Pemeriksaan masa berlaku")}</p>
                <p className="mt-1 text-xs leading-5">{simIsExpired ? l("The SIM has expired and cannot be verified as valid.", "SIM sudah kedaluwarsa dan tidak dapat diverifikasi sebagai valid.") : simForm.expiry_date ? l("The date is still valid; the admin must still compare it with the image.", "Tanggal masih aktif; admin tetap wajib mencocokkannya dengan gambar.") : l("Enter the date shown on the SIM.", "Isi tanggal sesuai dokumen SIM.")}</p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{l("2. Manual Verification", "2. Verifikasi Manual")}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{l("Check each item after comparing the OCR result with the original SIM image.", "Centang setelah admin membandingkan hasil OCR dengan gambar SIM asli.")}</p>
            <div className="mt-4 space-y-3">
              {manualCheckItems.map((item) => {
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
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{l("3. Final Decision", "3. Keputusan Akhir")}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{l("Waiting for review applies automatically until the admin selects one of the following decisions.", "Status menunggu peninjauan berlaku otomatis sampai admin memilih salah satu keputusan berikut.")}</p>
            <div className="mt-4 grid gap-3">
              {decisionOptions.map((option) => {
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
              <Field label={l("Admin notes", "Catatan admin")} required help={finalDecision === "revision_needed" ? l("This note will be shown to the driver as revision instructions.", "Catatan ini akan ditampilkan kepada driver sebagai instruksi revisi.") : l("State the basis for the manual inspection decision.", "Tuliskan dasar keputusan pemeriksaan manual.")}>
                <textarea required rows={3} className={inputClass} value={simForm.validation_notes} onChange={(e) => setSimForm({ ...simForm, validation_notes: e.target.value })} />
              </Field>
            </div>
            <button disabled={busy !== "" || !decisionReady} className="mt-5 min-h-11 rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50">
              {busy === "sim" ? l("Saving...", "Menyimpan...") : finalDecision === "valid" ? l("Verify SIM", "Verifikasi SIM") : finalDecision === "revision_needed" ? l("Send Back to Driver", "Kembalikan ke Driver") : finalDecision === "invalid" ? l("Reject SIM", "Tolak SIM") : l("Select a decision", "Pilih keputusan")}
            </button>
          </div>
          </div>
        </form>

        <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{l("Schedule competency test", "Jadwalkan tes kompetensi")}</h2>
          <p className="mt-1 text-sm text-slate-500">{l("The schedule appears immediately in the driver's onboarding workspace before approval and remains available in Notifications after approval.", "Jadwal langsung muncul di workspace onboarding driver sebelum persetujuan, lalu tetap tersedia di Notifikasi setelah persetujuan.")}</p>
          {savedScheduleTest ? (
            <div className="mt-5 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-emerald-900">{l("Saved schedule", "Jadwal tersimpan")}</p>
                  <p className="mt-1 text-xs leading-5 text-emerald-800/80">{l("The latest schedule has been saved and remains visible in the driver's workspace.", "Data jadwal terakhir sudah tersimpan dan tetap ditampilkan di workspace driver.")}</p>
                </div>
                <StatusBadge value={savedScheduleTest.effective_status || savedScheduleTest.status || "scheduled"} labels={statusLabels} />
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
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{l("Instructions / notes", "Instruksi / catatan")}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{savedScheduleTest.notes}</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {!simReadyForScheduling ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              {l("The test scheduling form appears after the admin selects Verify SIM.", "Form jadwal tes muncul setelah admin memilih Verifikasi SIM.")}
            </div>
          ) : (
            <form onSubmit={handleSchedule}>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label={l("Vehicle type", "Jenis kendaraan")} required><select required className={inputClass} value={scheduleForm.vehicle_type} onChange={(e) => setScheduleForm({ ...scheduleForm, vehicle_type: e.target.value })}><option value="pickup">Pickup</option><option value="van">Van</option><option value="truck">{l("Truck", "Truk")}</option><option value="box_truck">{l("Box Truck", "Truk Boks")}</option><option value="dump_truck">{l("Dump Truck", "Truk Jungkit")}</option></select></Field>
                <Field label={l("Date and time", "Tanggal dan waktu")} required><input required type="datetime-local" className={inputClass} value={scheduleForm.scheduled_at} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduled_at: e.target.value })} /></Field>
                <Field label={l("Test location", "Lokasi tes")} required><input required className={inputClass} value={scheduleForm.test_location} onChange={(e) => setScheduleForm({ ...scheduleForm, test_location: e.target.value })} /></Field>
                <Field label={l("Assessor name", "Nama penilai")} required><input required className={inputClass} value={scheduleForm.assessor_name} onChange={(e) => setScheduleForm({ ...scheduleForm, assessor_name: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Field label={l("Contact phone", "Nomor kontak")} required help={l("Enter 8–15 digits. This number is shown to the driver for questions about the schedule or test requirements.", "Masukkan 8–15 digit. Nomor ini ditampilkan kepada driver untuk pertanyaan jadwal atau persyaratan tes.")}><input required type="tel" inputMode="tel" maxLength={30} placeholder={l("Example: +62 812-3456-7890", "Contoh: +62 812-3456-7890")} className={inputClass} value={scheduleForm.contact_phone} onChange={(e) => setScheduleForm({ ...scheduleForm, contact_phone: e.target.value.replace(/[^\d+()\- ]/g, "") })} /></Field></div>
                <div className="sm:col-span-2"><Field label={l("Instructions / notes", "Instruksi / catatan")} required><textarea required rows={3} className={inputClass} value={scheduleForm.notes} onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })} /></Field></div>
              </div>
              <button disabled={busy !== "" || !scheduleReady} className="mt-5 min-h-11 rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50">{busy === "schedule" ? l("Scheduling...", "Menjadwalkan...") : savedScheduleTest ? l("Schedule another test", "Jadwalkan tes lain") : l("Schedule test", "Jadwalkan tes")}</button>
            </form>
          )}
        </section>

      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div><h2 className="text-xl font-semibold text-slate-900 dark:text-white">{l("Competency test result", "Hasil tes kompetensi")}</h2><p className="mt-1 text-sm text-slate-500">{l("Save the score and validity period for the selected test.", "Simpan nilai dan masa berlaku untuk tes yang dipilih.")}</p></div>
          {latestTests.length ? <select className={`${inputClass} md:max-w-sm`} value={selectedTest?.id || ""} onChange={(e) => setResultTestId(e.target.value)}>{latestTests.map((test) => <option key={test.id} value={test.id}>{formatVehicleType(test.vehicle_type, language)} · {statusLabels[test.effective_status] || test.effective_status.replaceAll("_", " ")}</option>)}</select> : null}
        </div>
        {!selectedTest ? <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">{l("No tests yet. Verify the SIM, then create the first test schedule.", "Belum ada tes. Verifikasi SIM lalu buat jadwal tes pertama.")}</div> : (
          <form onSubmit={handleResult} className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label={l("Result", "Hasil")} help={resultOptions.find((option) => option.value === resultForm.status)?.help}><select className={inputClass} value={resultForm.status} onChange={(e) => setResultForm({ ...resultForm, status: e.target.value })}>{resultOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
            <Field label={l("Test date", "Tanggal tes")}><input type="date" className={inputClass} value={resultForm.test_date} onChange={(e) => setResultForm({ ...resultForm, test_date: e.target.value })} /></Field>
            <Field label={l("Score (0–100)", "Nilai (0–100)")}><input type="number" min="0" max="100" className={inputClass} value={resultForm.score} onChange={(e) => setResultForm({ ...resultForm, score: e.target.value })} /></Field>
            <Field label={l("Valid until", "Berlaku sampai")} help={resultForm.status === "passed" ? l("Required when passed", "Wajib diisi jika lulus") : l("Not needed for this result", "Tidak diperlukan untuk hasil ini")}><input type="date" disabled={resultForm.status !== "passed"} className={inputClass} value={resultForm.status === "passed" ? resultForm.valid_until : ""} onChange={(e) => setResultForm({ ...resultForm, valid_until: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label={l("Result notes", "Catatan hasil")}><textarea rows={3} className={inputClass} value={resultForm.notes} onChange={(e) => setResultForm({ ...resultForm, notes: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><button disabled={busy !== ""} className="min-h-11 w-full rounded-2xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">{busy === "result" ? l("Saving...", "Menyimpan...") : l("Save result", "Simpan hasil")}</button></div>
          </form>
        )}
      </section>
        </div>
      </div>
    </div>
  )
}
