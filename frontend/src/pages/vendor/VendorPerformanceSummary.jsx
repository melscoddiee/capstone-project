import { useMemo, useState } from "react"

import DashboardIcon from "../../components/layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
import logoAsset from "../../assets/images/logo.jpg"

const CATEGORY_STYLES = {
  Good: {
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200",
    panel: "border-emerald-100 bg-emerald-50 dark:border-emerald-400/20 dark:bg-emerald-400/10",
    text: "text-emerald-700 dark:text-emerald-200",
    accent: "emerald",
  },
  Average: {
    badge: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200",
    panel: "border-amber-100 bg-amber-50 dark:border-amber-400/20 dark:bg-amber-400/10",
    text: "text-amber-700 dark:text-amber-200",
    accent: "amber",
  },
  Poor: {
    badge: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200",
    panel: "border-rose-100 bg-rose-50 dark:border-rose-400/20 dark:bg-rose-400/10",
    text: "text-rose-700 dark:text-rose-200",
    accent: "rose",
  },
}

const EMPTY_RESULT = {
  evaluation_status: "Under Review",
  performance_category: null,
  ml_prediction_category: null,
  insight: "Procurement has not published a performance summary yet.",
  recommendation: "Keep your profile and documents updated while procurement completes the review.",
  decision_note: "Your route execution, operational response, and transport compliance readiness are currently being evaluated.",
  evaluation_period: null,
  assessment_type: null,
  updated_at: null,
  items: [],
}

const PDF_LABELS = {
  id: {
    docTitle: "Laporan Evaluasi Kinerja Vendor",
    fallbackVendor: "Vendor",
    periodLabel: "PERIODE EVALUASI",
    reviewLabel: "JENIS EVALUASI",
    releaseLabel: "TANGGAL RILIS",
    summaryHeader: "RINGKASAN UNTUK VENDOR",
    accountStatus: "Status kualifikasi",
    performanceCategory: "Kategori kinerja",
    overviewHeader: "Gambaran Kinerja",
    guidanceHeader: "Arahan Tim Pengadaan",
    priorityHeader: "Prioritas Tindak Lanjut",
    detailsHeader: "RINCIAN AREA OPERASIONAL",
    detailsIntro: "Setiap area menampilkan hasil penilaian dan tindakan yang perlu diperhatikan vendor.",
    detailsEmpty: "Rincian per area tidak tersedia untuk periode ini.",
    focusWith: (titles) => `Fokus tindak lanjut periode ini: ${titles}.`,
    focusNone: "Tidak ada area kritis yang perlu ditindaklanjuti segera pada periode ini.",
    footer: "Dokumen ini dihasilkan otomatis dari hasil evaluasi tim pengadaan.",
    pageLabel: "Halaman 1",
    assessmentMonthly: "Evaluasi bulanan",
    statusSafe: "Aman",
    statusMonitored: "Dipantau",
    statusNeedsMonitor: "Perlu Dipantau",
    statusNeedsAction: "Perlu Tindakan",
    statusReviewed: "Direview",
  },
  en: {
    docTitle: "Vendor Performance Evaluation Report",
    fallbackVendor: "Vendor",
    periodLabel: "EVALUATION PERIOD",
    reviewLabel: "REVIEW TYPE",
    releaseLabel: "RELEASE DATE",
    summaryHeader: "VENDOR SUMMARY",
    accountStatus: "Qualification status",
    performanceCategory: "Performance category",
    overviewHeader: "Operational Overview",
    guidanceHeader: "Procurement Guidance",
    priorityHeader: "Follow-up Priority",
    detailsHeader: "OPERATIONAL AREA DETAILS",
    detailsIntro: "Each area shows the review result and action the vendor should pay attention to.",
    detailsEmpty: "Per-area details are not available for this period.",
    focusWith: (titles) => `Follow-up focus for this period: ${titles}.`,
    focusNone: "No critical areas require immediate follow-up in this period.",
    footer: "This document is generated automatically from the procurement review.",
    pageLabel: "Page 1",
    assessmentMonthly: "Monthly review",
    statusSafe: "Safe",
    statusMonitored: "Monitored",
    statusNeedsMonitor: "Needs Monitoring",
    statusNeedsAction: "Needs Action",
    statusReviewed: "Reviewed",
  },
}

const CATEGORY_LABEL_BY_LANG = {
  id: { Good: "Kuat", Average: "Stabil", Poor: "Perlu Tindakan", default: "Dalam Review" },
  en: { Good: "Strong", Average: "Stable", Poor: "Needs Action", default: "Under Review" },
}

const CRITERIA_LABEL_BY_LANG = {
  id: {
    KPI01: "Ketepatan Waktu",
    KPI02: "Keandalan Operasional",
    KPI03: "Kualitas Pelaksanaan Layanan",
    KPI04: "Kepatuhan dan Akurasi Dokumen",
    KPI05: "Pengendalian Insiden dan Keluhan",
    "On-Time Performance": "Ketepatan Waktu",
    "Operational Reliability": "Keandalan Operasional",
    "Service Execution Quality": "Kualitas Pelaksanaan Layanan",
    "Compliance & Documentation Accuracy": "Kepatuhan dan Akurasi Dokumen",
    "Incident & Complaint Control": "Pengendalian Insiden dan Keluhan",
  },
  en: {
    KPI01: "On-Time Performance",
    KPI02: "Operational Reliability",
    KPI03: "Service Execution Quality",
    KPI04: "Compliance & Documentation Accuracy",
    KPI05: "Incident & Complaint Control",
  },
}

const ITEM_DETAIL_BY_LANG = {
  id: {
    strong: "Memenuhi standar layanan pada periode evaluasi ini.",
    acceptable: "Memenuhi batas minimum, tetapi tetap perlu dipantau pada periode berikutnya.",
    follow_up: "Memerlukan tindakan perbaikan sebelum evaluasi periode berikutnya.",
    default: "Area ini telah ditinjau oleh procurement.",
  },
  en: {
    strong: "Met the service standard for this evaluation period.",
    acceptable: "Met the minimum standard but should remain monitored in the next period.",
    follow_up: "Requires corrective action before the next evaluation period.",
    default: "This area was reviewed by procurement.",
  },
}

const REPORT_NARRATIVE_BY_LANG = {
  id: {
    Good: {
      overview: "Kinerja operasional vendor stabil dan memenuhi standar pada periode evaluasi ini.",
      guidance: "Pertahankan konsistensi layanan dan lanjutkan pemantauan rutin pada setiap area operasional.",
    },
    Average: {
      overview: "Kinerja operasional memenuhi batas minimum, dengan beberapa area yang masih perlu dipantau.",
      guidance: "Tindak lanjuti area yang berstatus Dipantau agar performa meningkat pada periode berikutnya.",
    },
    Poor: {
      overview: "Kinerja operasional menunjukkan area penting yang memerlukan tindakan perbaikan.",
      guidance: "Selesaikan tindakan korektif pada area prioritas sebelum penugasan operasional berikutnya.",
    },
    default: {
      overview: "Procurement belum menerbitkan ringkasan performa untuk periode ini.",
      guidance: "Pastikan profil, dokumen, dan kesiapan operasional tetap diperbarui selama proses review.",
    },
  },
  en: {
    Good: {
      overview: "The vendor's operational performance was stable and met the standard for this evaluation period.",
      guidance: "Maintain service consistency and continue routine monitoring across all operational areas.",
    },
    Average: {
      overview: "Operational performance met the minimum standard, with several areas still requiring monitoring.",
      guidance: "Address monitored areas to improve performance in the next evaluation period.",
    },
    Poor: {
      overview: "Operational performance showed important areas that require corrective action.",
      guidance: "Complete corrective actions in priority areas before the next operational assignment.",
    },
    default: {
      overview: "Procurement has not published a performance summary for this period.",
      guidance: "Keep the profile, documents, and operational readiness updated while the review is in progress.",
    },
  },
}

const QUALIFICATION_TITLE_BY_LANG = {
  id: { Poor: "Perlu Perbaikan", Pass: "Lulus Kualifikasi", Review: "Dalam Review" },
  en: { Poor: "Needs Improvement", Pass: "Qualified", Review: "Under Review" },
}

const QUALIFICATION_CARD_BY_LANG = {
  id: {
    Poor: { title: "Perlu Perbaikan", description: "Procurement melihat beberapa area yang perlu ditindaklanjuti sebelum performa dinilai stabil.", icon: "alert" },
    Pass: { title: "Lulus Kualifikasi", description: "Perusahaan Anda memenuhi standar kelayakan pengadaan dan aktif menerima pesanan operasional.", icon: "shield" },
    Review: { title: "Dalam Review", description: "Procurement masih meninjau data kinerja dan kelengkapan operasional Anda.", icon: "clock" },
  },
  en: {
    Poor: { title: "Needs Improvement", description: "Procurement found some areas to address before your performance is rated stable.", icon: "alert" },
    Pass: { title: "Qualified", description: "Your company meets procurement eligibility standards and is actively receiving operational orders.", icon: "shield" },
    Review: { title: "Under Review", description: "Procurement is still reviewing your performance data and operational completeness.", icon: "clock" },
  },
}

const PERFORMANCE_UI_BY_LANG = {
  id: {
    qualStatus: "Status kualifikasi vendor",
    monthlyStatus: "Status bulanan",
    monthlyReport: "Laporan evaluasi bulanan",
    monthlyDetail: "Detail area penilaian tersedia di file PDF.",
  },
  en: {
    qualStatus: "Vendor qualification status",
    monthlyStatus: "Monthly status",
    monthlyReport: "Monthly evaluation report",
    monthlyDetail: "Assessment area details are available in the PDF file.",
  },
}

function formatAssessmentType(value, lang = "id") {
  const monthly = PDF_LABELS[lang]?.assessmentMonthly || PDF_LABELS.id.assessmentMonthly
  if (!value) return monthly
  if (value === "monthly") return monthly
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

function formatUpdatedAt(value, lang = "id") {
  if (!value) return lang === "en" ? "No evaluation yet" : "Belum ada evaluasi"
  const locale = lang === "en" ? "en-GB" : "id-ID"
  return new Date(value).toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatEvaluationPeriod(value, lang = "id") {
  if (!value) return lang === "en" ? "Not available" : "Belum tersedia"
  const [year, month] = String(value).split("-")
  if (year && month) {
    const date = new Date(Number(year), Number(month) - 1, 1)
    const locale = lang === "en" ? "en-GB" : "id-ID"
    return date.toLocaleDateString(locale, { month: "long", year: "numeric" })
  }
  return value
}

function formatItemStatus(item, lang = "id") {
  const L = PDF_LABELS[lang] || PDF_LABELS.id
  if (item.feedback_status) {
    const normalized = String(item.feedback_status).toLowerCase()
    if (normalized.includes("follow")) return L.statusNeedsAction
    if (normalized.includes("monitor")) return L.statusNeedsMonitor
    if (normalized.includes("strong") || normalized.includes("safe")) return L.statusSafe
    if (normalized.includes("accept")) return L.statusMonitored
    return item.feedback_status
  }
  if (item.score_category === "strong") return L.statusSafe
  if (item.score_category === "acceptable") return L.statusMonitored
  if (item.score_category === "follow_up") return L.statusNeedsAction
  return L.statusReviewed
}

function getCategoryLabel(category, lang = "id") {
  const map = CATEGORY_LABEL_BY_LANG[lang] || CATEGORY_LABEL_BY_LANG.id
  return map[category] || map.default
}

function getReportNarrative(category, lang = "id") {
  const narratives = REPORT_NARRATIVE_BY_LANG[lang] || REPORT_NARRATIVE_BY_LANG.id
  return narratives[category] || narratives.default
}

// PDF helpers

function sanitizePdfText(value, fallback = "", lang = "id") {
  const operationalIndicator = lang === "en" ? "operational indicator" : "indikator operasional"
  const evaluationResult = lang === "en" ? "evaluation result" : "hasil evaluasi"
  const cleaned = String(value || "")
    .replace(/(?:AHP|ML|machine learning|prediction|predicts?|probability)[^.?!]*(?:[.?!]|$)/gi, " ")
    .replace(/\b(?:raw score|skor mentah|nilai skor|model|probabilitas)\b[^.?!]*(?:[.?!]|$)/gi, " ")
    .replace(/\b[A-Za-z]+_[A-Za-z_]+\b/g, " ")
    .replace(/\bKPIs?\b/gi, operationalIndicator)
    .replace(/\bscore\b/gi, evaluationResult)
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, "")
    .replace(/\b\d+\.\d+\b/g, "")
    .replace(/\s+([,.])/g, "$1")
    .replace(/\s+/g, " ")
    .trim()

  return cleaned || fallback
}

function sanitizePdfTitle(value, fallback = "Area evaluasi", lang = "id") {
  const cleaned = sanitizePdfText(value, "", lang)
  return cleaned || fallback
}

function escapePdf(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ")
}

function wrapLines(text, maxLen = 80) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean)
  if (!words.length) return [""]
  const lines = []
  let cur = words[0]
  for (let i = 1; i < words.length; i++) {
    const next = `${cur} ${words[i]}`
    if (next.length <= maxLen) { cur = next } else { lines.push(cur); cur = words[i] }
  }
  lines.push(cur)
  return lines
}

function cmd(text, x, y, size = 10, font = "F1", rgb = "0.13 0.18 0.28") {
  return `BT /${font} ${size} Tf ${rgb} rg ${x} ${y} Td (${escapePdf(text)}) Tj ET`
}

function wrappedCmds(text, x, startY, { rgb = "0.31 0.38 0.50", font = "F1", lh = 14, maxLen = 78, size = 10 } = {}) {
  return wrapLines(text, maxLen).map((line, i) => cmd(line, x, startY - i * lh, size, font, rgb))
}

function bytesAscii(s) { return new TextEncoder().encode(s) }
function bytesBin(s) {
  const b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  return b
}

function buildPdf(stream, imgData) {
  const hasLogo = Boolean(imgData?.binary)
  const xobj = hasLogo ? " /XObject << /Logo 7 0 R >>" : ""
  const objs = [
    { parts: [bytesAscii("<< /Type /Catalog /Pages 2 0 R >>\n")] },
    { parts: [bytesAscii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n")] },
    { parts: [bytesAscii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xobj} >> /Contents 6 0 R >>\n`)] },
    { parts: [bytesAscii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n")] },
    { parts: [bytesAscii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\n")] },
    { parts: [bytesAscii(`<< /Length ${stream.length} >>\nstream\n${stream}endstream\n`)] },
  ]
  if (hasLogo) {
    objs.push({
      parts: [
        bytesAscii(`<< /Type /XObject /Subtype /Image /Width ${imgData.width} /Height ${imgData.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgData.binary.length} >>\nstream\n`),
        bytesBin(imgData.binary),
        bytesAscii("\nendstream\n"),
      ],
    })
  }

  const chunks = [bytesAscii("%PDF-1.4\n")]
  const offsets = [0]
  let len = chunks[0].length

  objs.forEach((obj, i) => {
    offsets.push(len)
    const head = bytesAscii(`${i + 1} 0 obj\n`)
    const tail = bytesAscii("endobj\n")
    chunks.push(head, ...obj.parts, tail)
    len += head.length + obj.parts.reduce((s, p) => s + p.length, 0) + tail.length
  })

  const xStart = len
  let trailer = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((o) => { trailer += `${String(o).padStart(10, "0")} 00000 n \n` })
  trailer += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xStart}\n%%EOF`
  chunks.push(bytesAscii(trailer))

  return new Blob(chunks, { type: "application/pdf" })
}

function loadLogo() {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const c = document.createElement("canvas")
      c.width = img.naturalWidth; c.height = img.naturalHeight
      const ctx = c.getContext("2d")
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0)
      const d = c.toDataURL("image/jpeg", 0.9)
      resolve({ binary: atob(d.split(",")[1]), width: c.width, height: c.height })
    }
    img.onerror = () => resolve(null)
    img.src = logoAsset
  })
}

async function downloadPdf({ vendorName, periodLabel, assessmentType, statusLabel, updatedAt, qualificationTitle, insight, recommendation, items, lang = "id" }) {
  const TXT = PDF_LABELS[lang] || PDF_LABELS.id
  const safeInsight = sanitizePdfText(insight, TXT.detailsEmpty, lang)
  const safeRec = sanitizePdfText(recommendation, TXT.focusNone, lang)
  const safeItems = items.map((it) => ({
    ...it,
    title: sanitizePdfTitle(it.title, lang === "en" ? "Evaluation area" : "Area evaluasi", lang),
    subtitle: sanitizePdfText(it.subtitle, "", lang),
    detail: sanitizePdfText(it.detail, lang === "en" ? "This area was reviewed by procurement." : "Area ini telah ditinjau oleh procurement.", lang),
  }))

  const logo = await loadLogo()

  const L = 50
  const R = 545
  const W = R - L
  const reportVendorName = sanitizePdfText(vendorName, "", lang) || TXT.fallbackVendor
  const priorityStatuses = [TXT.statusNeedsAction, TXT.statusNeedsMonitor]
  const priorityItems = safeItems.filter((item) => priorityStatuses.includes(item.status)).slice(0, 3)
  const focusSummary = priorityItems.length
    ? TXT.focusWith(priorityItems.map((item) => item.title).join(", "))
    : TXT.focusNone

  const cmds = [
    "0.96 0.98 0.98 rg 0 0 595 842 re f",
    "1 1 1 rg 36 56 523 750 re f",
    "0.04 0.55 0.50 rg 36 790 523 16 re f",
    logo ? "q 96 0 0 37 50 744 cm /Logo Do Q" : "",
    cmd(TXT.docTitle, L, 718, 18, "F2", "0.05 0.09 0.18"),
    cmd(reportVendorName, L, 700, 10, "F1", "0.39 0.46 0.58"),
    "0.88 0.92 0.92 rg 50 690 495 1 re f",

    "0.93 0.97 0.97 rg 50 636 155 44 re f",
    cmd(TXT.periodLabel, L + 8, 668, 7.5, "F2", "0.39 0.46 0.58"),
    cmd(periodLabel, L + 8, 650, 11, "F2", "0.04 0.55 0.50"),

    "0.93 0.97 0.97 rg 213 636 155 44 re f",
    cmd(TXT.reviewLabel, 221, 668, 7.5, "F2", "0.39 0.46 0.58"),
    cmd(assessmentType, 221, 650, 10.5, "F2", "0.05 0.09 0.18"),

    "0.93 0.97 0.97 rg 376 636 169 44 re f",
    cmd(TXT.releaseLabel, 384, 668, 7.5, "F2", "0.39 0.46 0.58"),
    cmd(updatedAt, 384, 650, 9, "F1", "0.05 0.09 0.18"),

    "0.04 0.55 0.50 rg 50 590 495 32 re f",
    cmd(TXT.summaryHeader, L + 12, 609, 9, "F2", "1 1 1"),
    cmd(`${TXT.accountStatus}: ${qualificationTitle}`, L + 12, 596, 8.5, "F1", "0.88 0.98 0.97"),
    cmd(`${TXT.performanceCategory}: ${statusLabel}`, 340, 596, 8.5, "F1", "0.88 0.98 0.97"),

    cmd(TXT.overviewHeader, L, 568, 9, "F2", "0.05 0.09 0.18"),
    ...wrappedCmds(safeInsight, L, 553, { size: 9, lh: 13, maxLen: 84 }),

    cmd(TXT.guidanceHeader, L, 514, 9, "F2", "0.05 0.09 0.18"),
    ...wrappedCmds(safeRec, L, 499, { size: 9, lh: 13, maxLen: 84, rgb: "0.39 0.46 0.58" }),
    cmd(TXT.priorityHeader, L, 466, 9, "F2", "0.05 0.09 0.18"),
    ...wrappedCmds(focusSummary, L, 451, { size: 8.7, lh: 12, maxLen: 88, rgb: "0.04 0.55 0.50", font: "F2" }),

    "0.88 0.92 0.92 rg 50 414 495 1 re f",
    cmd(TXT.detailsHeader, L, 402, 8.5, "F2", "0.39 0.46 0.58"),
    cmd(
      safeItems.length ? TXT.detailsIntro : TXT.detailsEmpty,
      L, 390, 9, "F1", "0.39 0.46 0.58",
    ),
  ].filter(Boolean)

  const statusColor = {
    [TXT.statusSafe]: "0.04 0.55 0.50",
    [TXT.statusMonitored]: "0.60 0.42 0.00",
    [TXT.statusNeedsMonitor]: "0.60 0.42 0.00",
    [TXT.statusNeedsAction]: "0.75 0.10 0.10",
    [TXT.statusReviewed]: "0.39 0.46 0.58",
  }
  const statusFromCategory = {
    follow_up: TXT.statusNeedsAction,
    acceptable: TXT.statusMonitored,
    strong: TXT.statusSafe,
  }

  let itemY = 374
  safeItems.slice(0, 5).forEach((item, i) => {
    const rawStatus = item.status || statusFromCategory[item.score_category] || TXT.statusReviewed
    const statusRgb = statusColor[rawStatus] || "0.39 0.46 0.58"
    const isCritical = rawStatus === TXT.statusNeedsAction

    const rowBg = isCritical ? "0.99 0.95 0.95" : "0.97 0.99 0.99"
    cmds.push(`${rowBg} rg ${L} ${itemY - 42} ${W} 44 re f`)

    const accentRgb = isCritical
      ? "0.75 0.10 0.10"
      : rawStatus === TXT.statusMonitored || rawStatus === TXT.statusNeedsMonitor
        ? "0.60 0.42 0.00"
        : "0.04 0.55 0.50"
    cmds.push(`${accentRgb} rg ${L} ${itemY - 42} 4 44 re f`)

    cmds.push(cmd(`${i + 1}. ${item.title}`, L + 10, itemY - 8, 10, "F2", "0.05 0.09 0.18"))

    if (item.subtitle) {
      cmds.push(cmd(item.subtitle, L + 10, itemY - 20, 8.5, "F1", "0.39 0.46 0.58"))
    }

    cmds.push(cmd(rawStatus, R - 94, itemY - 8, 8.5, "F2", statusRgb))

    const detailLines = wrapLines(item.detail, 76)
    detailLines.slice(0, 2).forEach((line, li) => {
      cmds.push(cmd(line, L + 10, itemY - 31 - li * 11, 8, "F1", "0.39 0.46 0.58"))
    })

    cmds.push(`0.88 0.92 0.92 rg ${L} ${itemY - 43} ${W} 0.5 re f`)

    itemY -= 54
  })

  cmds.push("0.04 0.55 0.50 rg 36 56 523 18 re f")
  cmds.push(cmd(TXT.footer, L, 62, 7.5, "F1", "0.85 0.95 0.95"))
  cmds.push(cmd(TXT.pageLabel, 510, 62, 7.5, "F1", "0.85 0.95 0.95"))

  const blob = buildPdf(`${cmds.join("\n")}\n`, logo)
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  const safePeriod = String(periodLabel || "report").toLowerCase().replace(/[^a-z0-9]+/g, "-")
  const filePrefix = lang === "en" ? "vendor-performance-report" : "laporan-evaluasi-vendor"
  a.href = url; a.download = `${filePrefix}-${safePeriod}.pdf`
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

// UI helpers

// Hanya memetakan penilaian asli per kriteria dari procurement.
// Tidak ada area yang dikarang: kalau procurement belum menilai, kembalikan [].
function buildEvaluationItemsFromResult(result, lang = "id") {
  if (!result?.items?.length) return []
  const criteriaLabels = CRITERIA_LABEL_BY_LANG[lang] || CRITERIA_LABEL_BY_LANG.id
  const detailLabels = ITEM_DETAIL_BY_LANG[lang] || ITEM_DETAIL_BY_LANG.id
  const fallbackTitle = lang === "en" ? "Evaluation area" : "Area evaluasi"
  return result.items.map((item) => {
    const title = criteriaLabels[item.criteria_code] || criteriaLabels[item.criteria_name] || item.criteria_name || fallbackTitle
    return {
      title,
      subtitle: "",
      status: formatItemStatus(item, lang),
      detail: item.follow_up_note || detailLabels[item.score_category] || detailLabels.default,
      score_category: item.score_category,
    }
  })
}

export function PerformanceCategoryBadge({ category }) {
  const { t } = usePreferences()
  const styles = CATEGORY_STYLES[category] || {
    badge: "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  }
  if (!category) {
    return (
      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        {t("vendor.perf.under_review", "Under Review")}
      </span>
    )
  }
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase ${styles.badge}`}>
      {category}
    </span>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function VendorPerformanceSummary({ result, history = [], loading = false }) {
  const { language, t } = usePreferences()
  const perfUi = PERFORMANCE_UI_BY_LANG[language] || PERFORMANCE_UI_BY_LANG.id
  const uiReportLanguage = language === "en" ? "en" : "id"
  const safeResult = result || EMPTY_RESULT
  const normalizedHistory = useMemo(() => {
    const items = Array.isArray(history) ? [...history] : []
    if (safeResult.evaluation_period && !items.some((item) => item.evaluation_period === safeResult.evaluation_period)) {
      items.unshift({
        evaluation_period: safeResult.evaluation_period,
        assessment_type: safeResult.assessment_type,
        status: safeResult.performance_category || safeResult.ml_prediction_category,
        recommendation: safeResult.recommendation,
        decision_note: safeResult.decision_note,
        created_at: safeResult.updated_at,
        total_score: null,
      })
    }
    return items.sort((a, b) => {
      const l = a?.evaluation_period || ""
      const r = b?.evaluation_period || ""
      return r.localeCompare(l)
    })
  }, [history, safeResult])

  const defaultSelectedPeriod = safeResult.evaluation_period || normalizedHistory[0]?.evaluation_period || ""
  const [selectedPeriod, setSelectedPeriod] = useState(defaultSelectedPeriod)
  const [selectedPdfLang, setSelectedPdfLang] = useState("")
  const pdfLang = selectedPdfLang || uiReportLanguage
  const effectiveSelectedPeriod = selectedPeriod || defaultSelectedPeriod

  const selectedIndex = normalizedHistory.findIndex((item) => item.evaluation_period === effectiveSelectedPeriod)
  const selectedHistoryEntry = selectedIndex >= 0 ? normalizedHistory[selectedIndex] : null
  const showingLatestDetails =
    !effectiveSelectedPeriod ||
    effectiveSelectedPeriod === safeResult.evaluation_period ||
    !selectedHistoryEntry

  const selectedCategory =
    selectedHistoryEntry?.status ||
    safeResult.performance_category ||
    safeResult.ml_prediction_category ||
    null

  const qualificationCardByLang = QUALIFICATION_CARD_BY_LANG[language] || QUALIFICATION_CARD_BY_LANG.id
  const qualificationKey = selectedCategory === "Poor" ? "Poor" : selectedCategory ? "Pass" : "Review"
  const qualification = qualificationCardByLang[qualificationKey]

  // Procurement dianggap sudah menerbitkan rapor jika ada kategori untuk periode terpilih.
  const hasPublishedReport = Boolean(selectedCategory)

  const visibleUpdatedAt = selectedHistoryEntry?.created_at || safeResult.updated_at
  const visibleAssessmentType = selectedHistoryEntry?.assessment_type || safeResult.assessment_type
  const visiblePeriod = effectiveSelectedPeriod || safeResult.evaluation_period
  const availableMonths = normalizedHistory.length
  const reportPeriodLabel = formatEvaluationPeriod(visiblePeriod, pdfLang)

  function handleDownload() {
    if (!hasPublishedReport) return
    const reportNarrative = getReportNarrative(selectedCategory, pdfLang)
    const qualificationTitleByLang = QUALIFICATION_TITLE_BY_LANG[pdfLang] || QUALIFICATION_TITLE_BY_LANG.id
    const qualificationTitleForPdf =
      selectedCategory === "Poor"
        ? qualificationTitleByLang.Poor
        : selectedCategory
          ? qualificationTitleByLang.Pass
          : qualificationTitleByLang.Review
    // Rincian area hanya diambil dari penilaian asli periode terbaru.
    const evaluationItems = showingLatestDetails
      ? buildEvaluationItemsFromResult(safeResult, pdfLang)
      : []
    downloadPdf({
      vendorName: safeResult.vendor_name || "",
      periodLabel: formatEvaluationPeriod(visiblePeriod, pdfLang),
      assessmentType: formatAssessmentType(visibleAssessmentType, pdfLang),
      statusLabel: getCategoryLabel(selectedCategory, pdfLang),
      updatedAt: formatUpdatedAt(visibleUpdatedAt, pdfLang),
      qualificationTitle: qualificationTitleForPdf,
      insight: reportNarrative.overview,
      recommendation: reportNarrative.guidance,
      items: evaluationItems,
      lang: pdfLang,
    })
  }

  if (loading) {
    return (
      <section className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
        {t("vendor.perf.loading", "Loading performance report...")}
      </section>
    )
  }

  return (
    <section className="vendor-performance-summary space-y-5">
      <div className="vendor-performance-qualification-card flex items-start justify-between gap-4 rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase text-slate-400">{perfUi.qualStatus}</p>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">{qualification.title}</h2>
          <span className="text-sm leading-6 text-slate-500 dark:text-slate-400">{qualification.description}</span>
        </div>
        <DashboardIcon name={qualification.icon} className="h-6 w-6" />
      </div>

      <div className="vendor-performance-period-row rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-slate-400">{perfUi.monthlyStatus}</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{perfUi.monthlyReport}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {perfUi.monthlyDetail}
            </p>
          </div>
          <span className="inline-flex w-fit rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-xs font-semibold uppercase text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200">
            {safeResult.evaluation_status || t("vendor.perf.under_review", "Under Review")}
          </span>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="vendor-performance-period-select relative inline-flex min-h-[2.75rem] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <DashboardIcon name="calendar" className="h-4 w-4 text-slate-400" />
            <span>{reportPeriodLabel}</span>
            <select
              value={effectiveSelectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              aria-label={t("vendor.perf.select_period", "Select report period")}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              {availableMonths ? (
                normalizedHistory.map((item) => (
                  <option key={item.evaluation_period} value={item.evaluation_period}>
                    {formatEvaluationPeriod(item.evaluation_period, pdfLang)}
                  </option>
                ))
              ) : (
                <option value="">{formatEvaluationPeriod(safeResult.evaluation_period, pdfLang)}</option>
              )}
            </select>
          </label>

          {hasPublishedReport ? (
            <>
              <div
                role="group"
                aria-label={t("vendor.perf.select_pdf_lang", "Select PDF language")}
                className="inline-flex min-h-[2.75rem] items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                {[
                  { value: "id", label: "ID" },
                  { value: "en", label: "EN" },
                ].map((opt) => {
                  const active = pdfLang === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedPdfLang(opt.value)}
                      aria-pressed={active}
                      className={`min-w-[2.5rem] rounded-lg px-3 py-1.5 transition ${
                        active
                          ? "bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300"
                          : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <DashboardIcon name="download" className="h-4 w-4" />
                {t("vendor.perf.download_pdf", "Download PDF")}
              </button>
            </>
          ) : (
            <span className="inline-flex min-h-[2.75rem] items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-sm font-medium text-slate-400 dark:border-slate-700 dark:text-slate-500">
              {t("vendor.perf.report_unavailable", "Report not available yet")}
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
