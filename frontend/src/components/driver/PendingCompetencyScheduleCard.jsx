import { useMemo } from "react"

import { usePreferences } from "../../hooks/usePreferences"
import { getPendingCompetencyStage } from "../../lib/driverCompetency"
import DashboardIcon from "../layout/DashboardIcon"

function formatVehicleType(value, language) {
  const localizedTypes = language === "id"
    ? { pickup: "Pickup", van: "Van", truck: "Truk", box_truck: "Truk Boks", dump_truck: "Truk Jungkit" }
    : { pickup: "Pickup", van: "Van", truck: "Truck", box_truck: "Box Truck", dump_truck: "Dump Truck" }
  if (localizedTypes[value]) return localizedTypes[value]
  return String(value || "-")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function formatSchedule(value, language) {
  if (!value) return "-"

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"

  return new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-GB", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(date)
}

export default function PendingCompetencyScheduleCard({ competency, compact = false }) {
  const { language } = usePreferences()
  const { scheduledTest } = useMemo(
    () => getPendingCompetencyStage(competency),
    [competency]
  )

  if (!scheduledTest) return null

  const isIndonesian = language === "id"
  const labels = isIndonesian
    ? {
        eyebrow: "TINDAKAN DIPERLUKAN",
        title: "Tes kompetensi sudah dijadwalkan",
        description: "Hadiri tes ini agar proses persetujuan akun dapat dilanjutkan.",
        date: "Tanggal dan waktu",
        vehicle: "Jenis kendaraan",
        location: "Lokasi",
        assessor: "Asesor",
        contact: "Nomor yang dapat dihubungi",
        notes: "Petunjuk admin",
        waiting: "Menunggu tes",
      }
    : {
        eyebrow: "ACTION REQUIRED",
        title: "Competency test scheduled",
        description: "Attend this test so your account approval can continue.",
        date: "Date and time",
        vehicle: "Vehicle type",
        location: "Location",
        assessor: "Assessor",
        contact: "Contact number",
        notes: "Admin instructions",
        waiting: "Waiting for test",
      }

  const details = [
    {
      icon: "calendar",
      label: labels.date,
      value: formatSchedule(scheduledTest.scheduled_at, language),
    },
    {
      icon: "truck",
      label: labels.vehicle,
      value: formatVehicleType(scheduledTest.vehicle_type, language),
    },
    {
      icon: "pin",
      label: labels.location,
      value: scheduledTest.test_location || "-",
    },
    {
      icon: "users",
      label: labels.assessor,
      value: scheduledTest.assessor_name || "-",
    },
  ]

  return (
    <section className={`overflow-hidden rounded-[28px] border border-sky-200 bg-white shadow-[0_16px_40px_rgba(14,116,144,0.12)] ${compact ? "p-5" : "p-6 lg:p-7"}`}>
      <div className="flex items-start gap-4">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
          <DashboardIcon name="calendar" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold tracking-[0.16em] text-sky-700">
              {labels.eyebrow}
            </p>
            <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              {labels.waiting}
            </span>
          </div>
          <h2 className="mt-2 text-xl font-bold text-slate-950">{labels.title}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{labels.description}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {details.map((item) => (
          <div key={item.label} className="flex min-w-0 items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3">
            <DashboardIcon name={item.icon} className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{item.label}</p>
              <p className="mt-1 break-words text-sm font-bold leading-5 text-slate-900">{item.value}</p>
            </div>
          </div>
        ))}
      </div>

      {scheduledTest.contact_phone ? (
        <a
          href={`tel:${String(scheduledTest.contact_phone).replace(/[^+\d]/g, "")}`}
          className="mt-3 flex min-h-12 items-center gap-3 rounded-2xl bg-teal-600 px-4 py-3 text-white transition hover:bg-teal-500"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <DashboardIcon name="phone" className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-teal-50/80">{labels.contact}</span>
            <span className="mt-0.5 block break-words text-sm font-bold">{scheduledTest.contact_phone}</span>
          </span>
        </a>
      ) : null}

      {scheduledTest.notes ? (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-amber-700">{labels.notes}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{scheduledTest.notes}</p>
        </div>
      ) : null}
    </section>
  )
}
