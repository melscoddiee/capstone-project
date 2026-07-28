import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation } from "react-router-dom"
import { useAuth } from "../../hooks/useAuth"
import { usePageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"

const PUBLIC_CHATBOT_PATH_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
]
const CHAT_SESSION_STORAGE_KEY_PREFIX = "w4c-chat-session-id"
const CHAT_MESSAGES_STORAGE_KEY_PREFIX = "w4c-chat-messages"
const CHAT_WORKSPACE_STORAGE_MIGRATION_KEY = "w4c-chat-workspace-storage-v2"
const HISTORY_LIMIT = 8
const STORED_MESSAGE_LIMIT = 50
const SOURCE_DISPLAY_LIMIT = 3
const SUGGESTED_QUESTION_LIMIT = 4
const BASE_WELCOME_MESSAGES = {
  id: "Aku bisa bantu jelaskan alur halaman ini, langkah berikutnya, dan alasan kenapa status tertentu masih tertahan.",
  en: "I can explain this page's workflow, the next steps, and why a particular status may still be blocked.",
}
const DEFAULT_STARTER_PROMPTS = [
  "Halaman ini digunakan untuk apa?",
  "Bagaimana flow pada halaman ini?",
  "Langkah berikutnya apa?",
  "Apa yang perlu saya cek di halaman ini?",
]
const DEFAULT_FOLLOW_UP_PROMPTS = [
  "Jelaskan langkah berikutnya di halaman ini",
  "Apa kemungkinan masalahnya di halaman ini?",
  "Tolong jelaskan lebih singkat untuk halaman ini",
]
const DEFAULT_ENGLISH_STARTER_PROMPTS = [
  "What is this page used for?",
  "How does the workflow on this page work?",
  "What should I do next?",
  "What should I check on this page?",
]
const DEFAULT_ENGLISH_FOLLOW_UP_PROMPTS = [
  "Explain the next step on this page",
  "What could block progress on this page?",
  "Summarize this page more briefly",
]
const FOLLOW_UP_RULES_BY_SCOPE = {
  admin_route_optimization: [
    {
      pattern: /generate clusters?|clustering/i,
      prompts: [
        "Apa yang harus dicek sebelum Generate Clusters?",
        "Setelah Generate Clusters lalu apa?",
        "Kenapa clustering belum bisa jalan?",
      ],
    },
    {
      pattern: /waiting jobs?|pickup jobs?/i,
      prompts: [
        "Kenapa waiting jobs masih ada?",
        "Bagaimana mengecek readiness waiting jobs?",
        "Apa langkah setelah waiting jobs siap?",
      ],
    },
    {
      pattern: /service date|tanggal/i,
      prompts: [
        "Kenapa service date penting di halaman ini?",
        "Apa yang perlu dicek setelah pilih service date?",
        "Kalau service date sudah dipilih langkah berikutnya apa?",
      ],
    },
    {
      pattern: /route detail|monitoring|review hasil route|review route/i,
      prompts: [
        "Kapan saya lanjut ke Route Detail?",
        "Kapan saya buka Route Monitoring?",
        "Apa yang perlu direview sebelum dispatch?",
      ],
    },
    {
      pattern: /route optimization|optimasi rute|optimisasi rute/i,
      prompts: [
        "Jelaskan step Route Optimization",
        "Apa output dari Route Optimization?",
        "Langkah berikutnya apa di halaman ini?",
      ],
    },
  ],
  admin_pickup_data: [
    {
      pattern: /validation|validasi|batch/i,
      prompts: [
        "Apa yang dicek saat validasi pickup?",
        "Kenapa batch belum siap?",
        "Kapan pickup bisa dikirim ke optimization?",
      ],
    },
  ],
  admin_route_monitoring: [
    {
      pattern: /status|progress|issue/i,
      prompts: [
        "Bagaimana membaca status route?",
        "Apa yang harus dicek kalau ada issue?",
        "Kapan saya perlu buka Route History?",
      ],
    },
  ],
  driver_dashboard: [
    {
      pattern: /route|next stop|pickup/i,
      prompts: [
        "Apa yang harus driver lakukan berikutnya?",
        "Bagaimana cek next stop?",
        "Kalau route belum muncul saya cek apa?",
      ],
    },
  ],
  customer_dashboard: [
    {
      pattern: /pickup|jadwal|payment|bayar|subscription|langganan/i,
      prompts: [
        "Kenapa customer belum melihat jadwal pickup?",
        "Apa arti status payment dan subscription?",
        "Langkah berikutnya apa untuk customer ini?",
      ],
    },
  ],
  customer_pickup_status: [
    {
      pattern: /jadwal|pickup|schedule|payment|subscription|aktif/i,
      prompts: [
        "Kenapa jadwal pickup belum muncul?",
        "Apa readiness yang harus dicek?",
        "Kalau subscription active tapi belum ada next pickup kenapa?",
      ],
    },
  ],
  customer_service_registration: [
    {
      pattern: /payment|continue|disabled|lokasi|package|paket/i,
      prompts: [
        "Kenapa Continue to Payment disabled?",
        "Apa field wajib di service registration?",
        "Kenapa koordinat Bali penting?",
      ],
    },
  ],
  waiting_approval: [
    {
      pattern: /waiting|menunggu|approval|review/i,
      prompts: [
        "Kenapa akun saya masih menunggu approval?",
        "Status waiting approval ini artinya apa?",
        "Kapan saya harus revisi data?",
      ],
    },
  ],
  pending_onboarding: [
    {
      pattern: /dokumen|document|profile|profil|submit/i,
      prompts: [
        "Apa yang masih kurang di onboarding saya?",
        "Dokumen apa yang wajib diupload dulu?",
        "Kapan saya bisa submit for review?",
      ],
    },
  ],
  vendor_documents: [
    {
      pattern: /dokumen|document|verifikasi|verification/i,
      prompts: [
        "Dokumen vendor apa yang wajib diupload?",
        "Kenapa vendor belum siap diverifikasi?",
        "Apa bedanya dokumen wajib dan supporting?",
      ],
    },
  ],
  procurement_vendor_detail: [
    {
      pattern: /vendor|evaluasi|evaluation|decision|recommend/i,
      prompts: [
        "Apa yang harus procurement review di vendor ini?",
        "Bagaimana membaca status evaluasi vendor?",
        "Apakah recommendation ini keputusan final?",
      ],
    },
  ],
  auth_login: [
    {
      pattern: /login|masuk|username|email|password/i,
      prompts: [
        "Apakah login bisa pakai username?",
        "Setelah login saya masuk ke halaman mana?",
        "Kalau akun belum approved apa yang terjadi?",
      ],
    },
  ],
  auth_register_driver: [
    {
      pattern: /register|daftar|site|password|akun/i,
      prompts: [
        "Apa langkah setelah register driver?",
        "Kenapa harus pilih site saat daftar?",
        "Apakah akun langsung bisa masuk dashboard?",
      ],
    },
  ],
  auth_register_vendor: [
    {
      pattern: /register|daftar|vendor|site|dokumen/i,
      prompts: [
        "Setelah vendor register langkah berikutnya apa?",
        "Kapan vendor mulai upload dokumen?",
        "Apakah vendor langsung approved setelah daftar?",
      ],
    },
  ],
  auth_register_procurement: [
    {
      pattern: /register|daftar|procurement|site|approval/i,
      prompts: [
        "Setelah procurement register langkah berikutnya apa?",
        "Kenapa akun procurement belum bisa masuk dashboard?",
        "Dokumen apa yang dibutuhkan setelah daftar?",
      ],
    },
  ],
}
const PROMPT_PRESETS_BY_SCOPE = {
  auth_login: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apakah login bisa pakai username?",
      "Setelah login saya masuk ke halaman mana?",
      "Kalau akun belum approved apa yang terjadi?",
    ],
    followUps: [
      "Kenapa saya belum masuk dashboard utama?",
      "Apa bedanya akun approved dan pending?",
      "Kalau lupa password saya harus ke mana?",
    ],
  },
  auth_register_driver: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa langkah setelah register driver?",
      "Kenapa harus pilih site saat daftar?",
      "Apakah akun langsung bisa masuk dashboard?",
    ],
    followUps: [
      "Dokumen apa yang dibutuhkan setelah daftar?",
      "Apa yang terjadi setelah create account?",
      "Bagaimana flow onboarding driver?",
    ],
  },
  auth_register_vendor: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa langkah setelah register vendor?",
      "Apakah vendor langsung approved?",
      "Kapan vendor upload dokumen?",
    ],
    followUps: [
      "Dokumen vendor apa yang wajib?",
      "Apa yang dicek admin saat review vendor?",
      "Bagaimana flow vendor setelah login?",
    ],
  },
  auth_register_procurement: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa langkah setelah register procurement?",
      "Apakah akun procurement langsung aktif?",
      "Kenapa saya belum bisa masuk dashboard?",
    ],
    followUps: [
      "Bagaimana flow approval procurement?",
      "Apa yang perlu dicek saat akun pending?",
      "Apa langkah setelah create account?",
    ],
  },
  admin_route_optimization: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Bagaimana flow pada halaman ini?",
      "Langkah berikutnya apa di Route Optimization?",
      "Kenapa route belum muncul?",
    ],
    followUps: [
      "Jelaskan step Route Optimization",
      "Apa yang harus dicek sebelum Generate Clusters?",
      "Kenapa waiting jobs masih ada?",
      "Kapan saya lanjut ke Route Detail atau Monitoring?",
    ],
  },
  admin_route_detail: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang bisa saya cek di Route Detail?",
      "Bagaimana flow review route detail?",
      "Bagaimana assign driver dari sini?",
    ],
    followUps: [
      "Jelaskan arti informasi route ini",
      "Apa langkah berikutnya setelah review route?",
      "Bagaimana assign driver?",
    ],
  },
  admin_pickup_data: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Bagaimana flow Pickup Data?",
      "Apa yang perlu dicek sebelum kirim ke optimization?",
      "Kenapa pickup belum siap?",
    ],
    followUps: [
      "Jelaskan validation flow di halaman ini",
      "Apa penyebab batch belum siap?",
      "Langkah berikutnya apa?",
    ],
  },
  admin_route_monitoring: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Bagaimana cara membaca status route di sini?",
      "Apa yang bisa dimonitor di halaman ini?",
      "Kalau ada issue saya cek apa dulu?",
    ],
    followUps: [
      "Jelaskan arti status route",
      "Apa yang harus dicek kalau route bermasalah?",
      "Bagaimana lanjut ke route history?",
    ],
  },
  admin_route_history: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Bagaimana membaca route history?",
      "Apa yang bisa saya review di halaman ini?",
      "Bagaimana cek route lama yang bermasalah?",
    ],
    followUps: [
      "Jelaskan perbedaan history dan monitoring",
      "Data apa saja yang penting di halaman ini?",
      "Apa langkah review berikutnya?",
    ],
  },
  driver_dashboard: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang harus driver lakukan di halaman ini?",
      "Langkah berikutnya apa?",
      "Kalau route belum muncul saya cek apa?",
    ],
    followUps: [
      "Jelaskan flow driver di halaman ini",
      "Apa yang harus dicek sebelum mulai route?",
      "Kalau ada masalah saya lakukan apa?",
    ],
  },
  vendor_dashboard: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang bisa vendor lakukan sekarang?",
      "Bagaimana flow vendor setelah approval?",
      "Fitur mana yang masih in development?",
    ],
    followUps: [
      "Apa yang harus vendor cek di dashboard ini?",
      "Bagaimana hubungan dashboard dengan dokumen vendor?",
      "Apa batasan vendor module saat ini?",
    ],
  },
  customer_dashboard: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Kenapa customer belum melihat jadwal pickup?",
      "Apa arti payment dan subscription status?",
      "Langkah berikutnya apa?",
    ],
    followUps: [
      "Kalau payment belum paid harus apa?",
      "Kalau subscription active tapi next pickup kosong kenapa?",
      "Apa yang perlu dicek dari service overview?",
    ],
  },
  customer_pickup_status: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Kenapa jadwal pickup belum muncul?",
      "Apa readiness yang harus dicek?",
      "Apa arti schedule visible?",
    ],
    followUps: [
      "Apa urutan readiness customer?",
      "Kalau next pickup belum ada apa penyebabnya?",
      "Kapan admin perlu generate pickup jobs?",
    ],
  },
  customer_service_registration: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Kenapa Continue to Payment disabled?",
      "Field wajib apa saja?",
      "Kenapa lokasi Bali harus valid?",
    ],
    followUps: [
      "Apa yang perlu dicek sebelum submit?",
      "Bagaimana package memengaruhi pickup day?",
      "Apa langkah setelah submit registration?",
    ],
  },
  vendor_profile: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Data vendor apa yang harus dilengkapi di sini?",
      "Apa yang dicek admin dari profil vendor?",
      "Kalau profil belum lengkap apa dampaknya?",
    ],
    followUps: [
      "Apa langkah setelah profile vendor lengkap?",
      "Kenapa vendor belum siap direview?",
      "Bagaimana flow profile ke documents?",
    ],
  },
  vendor_documents: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Dokumen vendor apa yang wajib diupload?",
      "Kenapa vendor belum siap diverifikasi?",
      "Apa bedanya dokumen wajib dan supporting?",
    ],
    followUps: [
      "Dokumen mana yang biasanya paling sering kurang?",
      "Apa yang dilakukan admin setelah dokumen lengkap?",
      "Kapan vendor bisa lanjut ke review?",
    ],
  },
  procurement_dashboard: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang bisa procurement lakukan sekarang?",
      "Bagaimana membaca priority vendor di sini?",
      "Mana yang sudah production dan mana yang masih prototype?",
    ],
    followUps: [
      "Apa langkah procurement berikutnya?",
      "Bagaimana dashboard ini terhubung ke evaluasi vendor?",
      "Apa batasan recommendation saat ini?",
    ],
  },
  procurement_vendor_detail: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang harus procurement review di vendor ini?",
      "Bagaimana membaca status evaluasi vendor?",
      "Apakah recommendation ini keputusan final?",
    ],
    followUps: [
      "Apa langkah setelah review vendor detail?",
      "Bagaimana kaitan evaluasi dengan ranking?",
      "Apa yang masih prototype di halaman ini?",
    ],
  },
  pending_onboarding: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Apa yang masih kurang di onboarding saya?",
      "Dokumen apa yang wajib diupload dulu?",
      "Kapan saya bisa submit for review?",
    ],
    followUps: [
      "Kenapa profile saya masih belum lengkap?",
      "Apa yang terjadi setelah submit for review?",
      "Kalau status sudah submitted tapi tidak bisa edit kenapa?",
    ],
  },
  waiting_approval: {
    starters: [
      "Halaman ini digunakan untuk apa?",
      "Kenapa akun saya masih menunggu approval?",
      "Status waiting approval ini artinya apa?",
      "Kapan saya harus revisi data?",
    ],
    followUps: [
      "Kenapa saya belum bisa masuk dashboard utama?",
      "Apa yang dicek admin saat review?",
      "Apa beda submitted, send back, on hold, dan rejected?",
    ],
  },
}

function normalizeChatError(error, language = "id") {
  const message = String(error?.message || error || "").trim()
  if (!message) {
    return language === "en"
      ? "The chatbot is currently unavailable."
      : "Chatbot sedang tidak tersedia saat ini."
  }

  if (message.includes("The string did not match the expected pattern")) {
    return language === "en"
      ? "The chatbot could not process this request. Try again shortly or use one of the suggested questions below."
      : "Chatbot belum bisa memproses permintaan ini. Coba lagi sebentar atau gunakan salah satu pertanyaan panduan di bawah."
  }

  if (message.includes("Failed to fetch")) {
    return language === "en"
      ? "The chatbot cannot connect to the server right now. Please try again shortly."
      : "Chatbot belum dapat terhubung ke server saat ini. Coba lagi sebentar."
  }

  return message
}

function resolveWebhookUrl() {
  const configuredWebhookUrl = import.meta.env.VITE_CHATBOT_WEBHOOK_URL?.trim()

  if (typeof window !== "undefined") {
    if (!configuredWebhookUrl) {
      return `${window.location.origin}/n8n/webhook/chatbot-help`
    }

    if (configuredWebhookUrl.startsWith("/")) {
      return configuredWebhookUrl
    }

    try {
      return new URL(configuredWebhookUrl).toString()
    } catch {
      return configuredWebhookUrl
    }
  }

  return configuredWebhookUrl || "http://localhost:5678/webhook/chatbot-help"
}

function createSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }

  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function sanitizeChatText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/gm, "$1$2")
    .replace(/^\s*[*•]\s+/gm, "- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function normalizeConfidence(value) {
  const confidence = String(value || "").trim().toLowerCase()
  return ["high", "medium", "low"].includes(confidence) ? confidence : ""
}

function normalizeResponseSources(value) {
  if (!value) {
    return []
  }

  const sourceItems = Array.isArray(value) ? value : [value]

  return sourceItems
    .map((source) => {
      if (typeof source === "string") {
        return {
          file: sanitizeChatText(source),
          section: "",
        }
      }

      if (!source || typeof source !== "object") {
        return null
      }

      return {
        file: sanitizeChatText(
          source.file || source.file_name || source.source_path || source.source || ""
        ),
        section: sanitizeChatText(source.section || source.heading || source.topic || ""),
      }
    })
    .filter((source) => source?.file || source?.section)
    .slice(0, SOURCE_DISPLAY_LIMIT)
}

function normalizeSuggestedQuestions(value) {
  const questionItems = Array.isArray(value) ? value : []

  return uniquePrompts(
    questionItems.map((question) => sanitizeChatText(question))
  ).slice(0, SUGGESTED_QUESTION_LIMIT)
}

function normalizeChatbotResponse(payload) {
  if (!payload) {
    return {
      reply: "",
      sources: [],
      confidence: "",
      suggestedQuestions: [],
    }
  }

  if (typeof payload === "string") {
    return {
      reply: sanitizeChatText(payload),
      sources: [],
      confidence: "",
      suggestedQuestions: [],
    }
  }

  if (Array.isArray(payload)) {
    return normalizeChatbotResponse(payload[0])
  }

  const text = payload.reply || payload.text || payload.output || ""
  const reply =
    typeof text === "string"
      ? sanitizeChatText(text)
      : sanitizeChatText(JSON.stringify(text))

  return {
    reply,
    sources: normalizeResponseSources(payload.sources || payload.source),
    confidence: normalizeConfidence(payload.confidence),
    suggestedQuestions: normalizeSuggestedQuestions(
      payload.suggestedQuestions ||
        payload.suggested_questions ||
        payload.followUpPrompts ||
        payload.follow_up_prompts
    ),
  }
}

function resolveViewerRole(user, pageScope) {
  const explicitRole = user?.role || user?.requested_role
  if (explicitRole) return explicitRole
  if (pageScope.includes("vendor")) return "vendor"
  if (pageScope.includes("procurement")) return "procurement_staff"
  if (pageScope.includes("driver") || pageScope.includes("onboarding") || pageScope.includes("waiting")) {
    return "driver"
  }
  return "guest"
}

function resolveChatWorkspace(pathname, pageScope, userRole) {
  const pathWorkspace = ["admin", "customer", "vendor", "procurement", "driver"]
    .find((workspace) => pathname === `/${workspace}` || pathname.startsWith(`/${workspace}/`))

  if (pathWorkspace) {
    return pathWorkspace
  }

  const normalizedScope = String(pageScope || "").toLowerCase()
  const scopeWorkspace = ["admin", "customer", "vendor", "procurement", "driver"]
    .find((workspace) => normalizedScope === workspace || normalizedScope.startsWith(`${workspace}_`))

  if (scopeWorkspace) {
    return scopeWorkspace
  }

  const normalizedRole = String(userRole || "").toLowerCase()
  if (normalizedRole.includes("admin")) return "admin"
  if (normalizedRole.includes("procurement")) return "procurement"
  if (["customer", "vendor", "driver"].includes(normalizedRole)) return normalizedRole
  return "public"
}

function buildWelcomeMessage(pageContext, pageSnapshot, language = "id") {
  const isEnglish = language === "en"
  const pageLabel = pageContext?.pageLabel || (isEnglish ? "this page" : "halaman ini")
  const status = String(pageSnapshot?.pageState?.status || "").trim()
  const statusText = status
    ? isEnglish
      ? ` Current status: ${status.replace(/_/g, " ")}.`
      : ` Status saat ini: ${status.replace(/_/g, " ")}.`
    : ""

  const indonesianMessageByScope = {
    auth_login: `Aku bisa bantu jelaskan cara login, kenapa akun belum masuk dashboard utama, dan apa arti pending approval di ${pageLabel}.${statusText}`,
    auth_register_driver: `Aku bisa bantu jelaskan alur daftar driver, field yang wajib diisi, dan langkah onboarding setelah akun dibuat di ${pageLabel}.${statusText}`,
    auth_register_vendor: `Aku bisa bantu jelaskan alur daftar vendor, kesiapan dokumen, dan langkah setelah akun vendor dibuat di ${pageLabel}.${statusText}`,
    auth_register_procurement: `Aku bisa bantu jelaskan alur daftar procurement staff, approval account, dan langkah setelah akun dibuat di ${pageLabel}.${statusText}`,
    pending_onboarding: `Aku bisa bantu cek apa yang masih kurang di onboarding ini, dokumen wajib, dan kapan akun siap di-submit untuk review.${statusText}`,
    waiting_approval: `Aku bisa bantu jelaskan kenapa akun masih menunggu review, arti status approval, dan kapan kamu perlu revisi data.${statusText}`,
    vendor_documents: `Aku bisa bantu jelaskan dokumen vendor yang wajib, alasan verifikasi belum siap, dan langkah setelah dokumen lengkap.${statusText}`,
    procurement_vendor_detail: `Aku bisa bantu jelaskan apa yang perlu procurement review pada vendor ini, arti status evaluasi, dan batasan recommendation saat ini.${statusText}`,
  }

  const englishMessageByScope = {
    auth_login: `I can explain how to sign in, why an account may not reach the main dashboard, and what pending approval means on ${pageLabel}.${statusText}`,
    auth_register_driver: `I can explain driver registration, required fields, and the onboarding steps after creating an account on ${pageLabel}.${statusText}`,
    auth_register_vendor: `I can explain vendor registration, document readiness, and the steps after creating a vendor account on ${pageLabel}.${statusText}`,
    auth_register_procurement: `I can explain procurement staff registration, account approval, and the steps after creating an account on ${pageLabel}.${statusText}`,
    pending_onboarding: `I can help identify missing onboarding information, required documents, and when the account is ready for review.${statusText}`,
    waiting_approval: `I can explain why the account is awaiting review, what its approval status means, and when revisions are needed.${statusText}`,
    vendor_documents: `I can explain required vendor documents, why verification is not ready, and what happens after the documents are complete.${statusText}`,
    procurement_vendor_detail: `I can explain what procurement should review, what the evaluation status means, and the current limits of the recommendation.${statusText}`,
  }

  const messageByScope = isEnglish ? englishMessageByScope : indonesianMessageByScope
  const fallback = isEnglish
    ? `${BASE_WELCOME_MESSAGES.en} Current focus: ${pageLabel}.${statusText}`
    : `${BASE_WELCOME_MESSAGES.id} Fokus saat ini: ${pageLabel}.${statusText}`
  return messageByScope[pageContext?.pageScope] || fallback
}

function buildChatScopeKey(user, userRole, chatWorkspace, language) {
  const userIdentity =
    user?.id ||
    user?.email ||
    user?.username ||
    user?.phone_number ||
    user?.requested_email ||
    "anonymous"

  return `${CHAT_SESSION_STORAGE_KEY_PREFIX}:${chatWorkspace}:${userRole}:${language}:${userIdentity}`
}

function buildChatMessagesStorageKey(chatScopeKey) {
  return chatScopeKey.replace(
    CHAT_SESSION_STORAGE_KEY_PREFIX,
    CHAT_MESSAGES_STORAGE_KEY_PREFIX
  )
}

function resolveChatSessionId(storageKey) {
  if (typeof window === "undefined") {
    return createSessionId()
  }

  const existingSessionId = window.localStorage.getItem(storageKey)
  if (existingSessionId) {
    return existingSessionId
  }

  const newSessionId = createSessionId()
  window.localStorage.setItem(storageKey, newSessionId)
  return newSessionId
}

function buildHistoryPayload(messages) {
  return messages
    .filter((message) => message.id !== "welcome")
    .slice(-HISTORY_LIMIT)
    .map((message) => ({
      role: message.sender === "assistant" ? "assistant" : "user",
      content: message.text,
    }))
}

function createWelcomeChatMessage(welcomeMessage) {
  return {
    id: "welcome",
    sender: "assistant",
    text: welcomeMessage,
  }
}

function normalizeStoredChatMessages(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .filter((message) => message?.id && message?.sender && message?.text)
    .filter((message) => ["assistant", "user"].includes(message.sender))
    .map((message) => ({
      id: String(message.id),
      sender: message.sender,
      text: sanitizeChatText(message.text),
      confidence: normalizeConfidence(message.confidence),
      sources: normalizeResponseSources(message.sources),
      suggestedQuestions: normalizeSuggestedQuestions(message.suggestedQuestions),
    }))
    .filter((message) => message.text)
    .slice(-STORED_MESSAGE_LIMIT)
}

function loadStoredChatMessages(storageKey) {
  if (typeof window === "undefined") {
    return []
  }

  try {
    const rawMessages = window.localStorage.getItem(storageKey)
    return normalizeStoredChatMessages(JSON.parse(rawMessages || "[]"))
  } catch {
    return []
  }
}

function persistStoredChatMessages(storageKey, messages) {
  if (typeof window === "undefined") {
    return
  }

  const storedMessages = normalizeStoredChatMessages(
    messages.filter((message) => message.id !== "welcome")
  )

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(storedMessages))
  } catch {
    // localStorage may be unavailable or full; chatbot should still work in-memory.
  }
}

function clearStoredChat(storageKey, messagesStorageKey) {
  if (typeof window === "undefined") {
    return
  }

  try {
    window.localStorage.removeItem(storageKey)
    window.localStorage.removeItem(messagesStorageKey)
  } catch {
    // Clearing chat is best-effort; the in-memory conversation can still reset.
  }
}

function clearLegacyUnscopedChatStorage() {
  if (typeof window === "undefined") {
    return
  }

  try {
    if (window.localStorage.getItem(CHAT_WORKSPACE_STORAGE_MIGRATION_KEY) === "done") {
      return
    }

    const legacyKeys = []
    const prefixes = [CHAT_SESSION_STORAGE_KEY_PREFIX, CHAT_MESSAGES_STORAGE_KEY_PREFIX]

    for (let index = 0; index < window.localStorage.length; index += 1) {
      const storageKey = window.localStorage.key(index)
      if (!storageKey) continue

      const prefix = prefixes.find((candidate) => storageKey.startsWith(`${candidate}:`))
      if (!prefix) continue

      const scopeSegments = storageKey.slice(prefix.length + 1).split(":")
      if (scopeSegments.length === 2) {
        legacyKeys.push(storageKey)
      }
    }

    legacyKeys.forEach((storageKey) => window.localStorage.removeItem(storageKey))
    window.localStorage.setItem(CHAT_WORKSPACE_STORAGE_MIGRATION_KEY, "done")
  } catch {
    // Storage cleanup is best-effort; workspace-scoped keys still prevent reuse.
  }
}

function buildLocalizedPageHint(pageContext, language) {
  const pageLabel = pageContext?.pageLabel || (language === "en" ? "this page" : "halaman ini")
  return language === "en"
    ? `Answer in English. Give guidance for ${pageLabel}, including its current workflow, visible status, blockers, and next actions.`
    : `Jawab dalam bahasa Indonesia. Berikan panduan untuk ${pageLabel}, termasuk alur, status, hambatan, dan tindakan berikutnya.`
}

function buildLocalizedSnapshotSummary(pageSnapshot, pageContext, language) {
  const isEnglish = language === "en"
  const pageLabel = pageSnapshot?.pageTitle || pageContext?.pageLabel || (isEnglish ? "Unknown" : "Tidak diketahui")
  const status = String(pageSnapshot?.pageState?.status || (isEnglish ? "unavailable" : "tidak tersedia")).replaceAll("_", " ")
  const actions = Array.isArray(pageSnapshot?.visibleActions)
    ? pageSnapshot.visibleActions.filter(Boolean).slice(0, 6)
    : []
  const lines = isEnglish
    ? ["Current UI State:", `- Page: ${pageLabel}`, `- Current status: ${status}`]
    : ["Kondisi UI Saat Ini:", `- Halaman: ${pageLabel}`, `- Status saat ini: ${status}`]
  if (actions.length) {
    lines.push(`${isEnglish ? "- Available actions" : "- Tindakan tersedia"}: ${actions.join(", ")}`)
  }
  return lines.join("\n")
}

function buildChatPageSnapshot(pageSnapshot, pageHint, language) {
  if (!pageSnapshot) return null
  if (language !== "en") {
    return { ...pageSnapshot, pageHint }
  }

  const snapshot = { ...pageSnapshot }
  const pageData = { ...(pageSnapshot.pageData || {}) }
  delete snapshot.nextRecommendedStep
  delete pageData.nextRecommendedStep
  return {
    ...snapshot,
    pageHint,
    pageData,
  }
}

function buildCurrentPageContext(pathname, pageContext, pageSnapshotSummary, pageHint) {
  return {
    pathname,
    pageScope: pageContext.pageScope,
    pageLabel: pageContext.pageLabel,
    pageHint,
    pageSnapshotSummary,
  }
}

function hasPageContextChanged(previousContext, currentContext) {
  if (!previousContext || !currentContext) {
    return false
  }

  return (
    previousContext.pathname !== currentContext.pathname ||
    previousContext.pageScope !== currentContext.pageScope
  )
}

function buildPageTransition(previousContext, currentContext) {
  const changed = hasPageContextChanged(previousContext, currentContext)

  return {
    changed,
    from: changed ? previousContext : null,
    to: currentContext,
  }
}

function getPromptPreset(pageScope, language) {
  if (language === "en") {
    return {
      starters: DEFAULT_ENGLISH_STARTER_PROMPTS,
      followUps: DEFAULT_ENGLISH_FOLLOW_UP_PROMPTS,
    }
  }
  return PROMPT_PRESETS_BY_SCOPE[pageScope] || {
    starters: DEFAULT_STARTER_PROMPTS,
    followUps: DEFAULT_FOLLOW_UP_PROMPTS,
  }
}

function uniquePrompts(prompts) {
  return [...new Set(prompts.filter(Boolean))]
}

function promptMatchesLanguage(prompt, language) {
  if (language !== "en") return true
  return !/\b(apa|bagaimana|kenapa|kapan|halaman|langkah|akun|dokumen|belum|sudah|saya|harus|bisa|yang|dan|atau|setelah|sebelum)\b/i.test(
    String(prompt || "")
  )
}

function getDynamicFollowUpPrompts(pageScope, assistantText, fallbackPrompts, language) {
  if (language === "en") {
    return fallbackPrompts
  }
  const normalizedText = String(assistantText || "").trim()
  if (!normalizedText) {
    return fallbackPrompts
  }

  const rules = FOLLOW_UP_RULES_BY_SCOPE[pageScope] || []
  const matchedPrompts = rules
    .filter((rule) => rule.pattern.test(normalizedText))
    .flatMap((rule) => rule.prompts)

  if (!matchedPrompts.length) {
    return fallbackPrompts
  }

  return uniquePrompts([...matchedPrompts, ...fallbackPrompts]).slice(0, 4)
}

export default function FloatingChatbot() {
  const { user } = useAuth()
  const { language } = usePreferences()
  const location = useLocation()
  const { pageContext, pageSnapshot } = usePageSnapshot()
  const webhookUrl = resolveWebhookUrl()
  const userRole = resolveViewerRole(user, pageContext.pageScope)
  const chatWorkspace = resolveChatWorkspace(
    location.pathname,
    pageContext.pageScope,
    userRole
  )
  const isIndonesian = language === "id"
  const localizedPageHint = useMemo(
    () => buildLocalizedPageHint(pageContext, language),
    [language, pageContext]
  )
  const localizedPageSnapshotSummary = useMemo(
    () => buildLocalizedSnapshotSummary(pageSnapshot, pageContext, language),
    [language, pageContext, pageSnapshot]
  )
  const chatbotPageSnapshot = useMemo(
    () => buildChatPageSnapshot(pageSnapshot, localizedPageHint, language),
    [language, localizedPageHint, pageSnapshot]
  )

  const chatbotLayoutText = {
    badge: isIndonesian ? "Asisten bantuan" : "Help assistant",
    title: isIndonesian ? "Asisten Waste4Change" : "Waste4Change Assistant",
    quickHelp: isIndonesian
      ? `Bantuan cepat untuk ${pageContext.pageLabel}`
      : `Quick help for ${pageContext.pageLabel}`,
    suggestedQuestions: isIndonesian ? "Pertanyaan lanjutan" : "Suggested next questions",
    send: isIndonesian ? "Kirim" : "Send",
    copy: isIndonesian ? "Salin" : "Copy",
    copied: isIndonesian ? "Tersalin" : "Copied",
    assistant: isIndonesian ? "Asisten" : "Assistant",
    clearChat: isIndonesian ? "Hapus chat" : "Clear chat",
    extendUp: isIndonesian ? "Perpanjang ke atas" : "Extend upward",
    shrinkHeight: isIndonesian ? "Pendekkan panel" : "Shrink panel",
    expand: isIndonesian ? "Perbesar" : "Expand",
    collapse: isIndonesian ? "Perkecil" : "Collapse",
    closeAssistant: isIndonesian ? "Tutup asisten" : "Close assistant",
    openAssistant: isIndonesian
      ? "Buka Asisten Waste4Change"
      : "Open Waste4Change Assistant",
    placeholder: isIndonesian
      ? `Tanya tentang ${pageContext.pageLabel.toLowerCase()}...`
      : `Ask about ${pageContext.pageLabel.toLowerCase()}...`,
    loading: isIndonesian
      ? "Menyusun jawaban berdasarkan konteks halaman..."
      : "Preparing an answer based on this page context...",
  }

  const welcomeMessage = useMemo(
    () => buildWelcomeMessage(pageContext, pageSnapshot, language),
    [language, pageContext, pageSnapshot]
  )
  const welcomeMessageRef = useRef(welcomeMessage)
  const chatScrollContainerRef = useRef(null)
  const chatEndRef = useRef(null)
  const currentPageContext = useMemo(
    () =>
      buildCurrentPageContext(
        location.pathname,
        pageContext,
        localizedPageSnapshotSummary,
        localizedPageHint
      ),
    [localizedPageHint, localizedPageSnapshotSummary, location.pathname, pageContext]
  )
  const previousPageContextRef = useRef(currentPageContext)
  const latestPageTransitionRef = useRef(
    buildPageTransition(null, currentPageContext)
  )
  const chatScopeKey = useMemo(
    () => buildChatScopeKey(user, userRole, chatWorkspace, language),
    [chatWorkspace, language, user, userRole]
  )
  const chatMessagesStorageKey = useMemo(
    () => buildChatMessagesStorageKey(chatScopeKey),
    [chatScopeKey]
  )
  const activeChatScopeKeyRef = useRef(chatScopeKey)
  activeChatScopeKeyRef.current = chatScopeKey
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [copiedMessageId, setCopiedMessageId] = useState("")
  const [hydratedMessagesStorageKey, setHydratedMessagesStorageKey] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [extendedHeight, setExtendedHeight] = useState(false)
  const [mobileDocked, setMobileDocked] = useState(false)
  const [messages, setMessages] = useState([createWelcomeChatMessage(welcomeMessage)])
  const promptPreset = useMemo(
    () => getPromptPreset(pageContext.pageScope, language),
    [language, pageContext.pageScope]
  )
  const starterPrompts = promptPreset.starters
  const followUpPrompts = promptPreset.followUps
  const hasConversation = messages.some((message) => message.id !== "welcome")
  const latestAssistantMessage = useMemo(
    () => [...messages].reverse().find((message) => message.sender === "assistant" && message.id !== "welcome"),
    [messages]
  )
  const visiblePromptChips = useMemo(() => {
    if (!hasConversation) {
      return starterPrompts
    }

    const responseSuggestedQuestions = latestAssistantMessage?.suggestedQuestions?.filter(
      (prompt) => promptMatchesLanguage(prompt, language)
    )
    if (responseSuggestedQuestions?.length) {
      return responseSuggestedQuestions
    }

    return getDynamicFollowUpPrompts(
      pageContext.pageScope,
      latestAssistantMessage?.text,
      followUpPrompts,
      language
    )
  }, [
    followUpPrompts,
    hasConversation,
    latestAssistantMessage?.suggestedQuestions,
    latestAssistantMessage?.text,
    language,
    pageContext.pageScope,
    starterPrompts,
  ])

  const isSupportedPublicPath = useMemo(
    () =>
      PUBLIC_CHATBOT_PATH_PREFIXES.some((path) => location.pathname.startsWith(path)),
    [location.pathname]
  )
  const shouldHide = useMemo(
    () => !user && !isSupportedPublicPath,
    [isSupportedPublicPath, user]
  )
  const pageStatusLabel = useMemo(
    () => String(pageSnapshot?.pageState?.status || "").replace(/_/g, " ").trim(),
    [pageSnapshot?.pageState?.status]
  )

  useEffect(() => {
    setMobileDocked(false)
  }, [location.pathname])

  useEffect(() => {
    if (open) {
      setMobileDocked(false)
    }
  }, [open])

  useEffect(() => {
    if (shouldHide || open || typeof window === "undefined") {
      return undefined
    }

    const mobileQuery = window.matchMedia("(max-width: 640px)")
    const dockOnPageInteraction = (event) => {
      if (!mobileQuery.matches) {
        return
      }

      if (event?.target?.closest?.(".floating-chatbot")) {
        return
      }

      setMobileDocked(true)
    }

    window.addEventListener("scroll", dockOnPageInteraction, { passive: true })
    window.addEventListener("touchstart", dockOnPageInteraction, { passive: true, capture: true })
    window.addEventListener("pointerdown", dockOnPageInteraction, { passive: true, capture: true })

    return () => {
      window.removeEventListener("scroll", dockOnPageInteraction)
      window.removeEventListener("touchstart", dockOnPageInteraction, { capture: true })
      window.removeEventListener("pointerdown", dockOnPageInteraction, { capture: true })
    }
  }, [open, shouldHide])

  useEffect(() => {
    welcomeMessageRef.current = welcomeMessage
  }, [welcomeMessage])

  useEffect(() => {
    clearLegacyUnscopedChatStorage()
  }, [])

  useEffect(() => {
    const previousContext = previousPageContextRef.current
    const pageTransition = buildPageTransition(
      previousContext,
      currentPageContext
    )

    latestPageTransitionRef.current = pageTransition
    previousPageContextRef.current = currentPageContext
  }, [currentPageContext])

  useEffect(() => {
    setHydratedMessagesStorageKey("")
    setOpen(false)
    setInput("")
    setLoading(false)
    setError("")
    setCopiedMessageId("")
    setMessages([
      createWelcomeChatMessage(welcomeMessageRef.current),
      ...loadStoredChatMessages(chatMessagesStorageKey),
    ])
    setHydratedMessagesStorageKey(chatMessagesStorageKey)
  }, [chatMessagesStorageKey])

  useEffect(() => {
    setMessages((current) => {
      if (!current.length || current[0]?.id !== "welcome") {
        return [createWelcomeChatMessage(welcomeMessage), ...current]
      }

      if (current[0].text === welcomeMessage) {
        return current
      }

      return [createWelcomeChatMessage(welcomeMessage), ...current.slice(1)]
    })
  }, [welcomeMessage])

  useEffect(() => {
    if (hydratedMessagesStorageKey !== chatMessagesStorageKey) {
      return
    }

    persistStoredChatMessages(chatMessagesStorageKey, messages)
  }, [chatMessagesStorageKey, hydratedMessagesStorageKey, messages])

  useEffect(() => {
    if (!open) {
      return
    }

    const scrollContainer = chatScrollContainerRef.current
    const chatEnd = chatEndRef.current

    if (!scrollContainer || !chatEnd) {
      return
    }

    chatEnd.scrollIntoView({
      behavior: "smooth",
      block: "end",
    })
  }, [messages.length, loading, open])

  if (shouldHide) return null

  async function handleCopyMessage(messageId, text) {
    if (!text) return

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const helperTextarea = document.createElement("textarea")
        helperTextarea.value = text
        helperTextarea.setAttribute("readonly", "")
        helperTextarea.style.position = "absolute"
        helperTextarea.style.left = "-9999px"
        document.body.appendChild(helperTextarea)
        helperTextarea.select()
        document.execCommand("copy")
        document.body.removeChild(helperTextarea)
      }

      setCopiedMessageId(messageId)
      window.setTimeout(() => {
        setCopiedMessageId((current) => (current === messageId ? "" : current))
      }, 1800)
    } catch {
      setError(isIndonesian ? "Pesan chat belum dapat disalin saat ini." : "Unable to copy the chat message right now.")
    }
  }

  async function sendMessage(nextMessage) {
    const message = String(nextMessage || "").trim()
    if (!message || loading) return

    const requestChatScopeKey = chatScopeKey
    const sessionId = resolveChatSessionId(chatScopeKey)
    const history = buildHistoryPayload(messages)
    const pageTransition = latestPageTransitionRef.current
    latestPageTransitionRef.current = buildPageTransition(
      currentPageContext,
      currentPageContext
    )

    setInput("")
    setError("")
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, sender: "user", text: message },
    ])

    if (!webhookUrl) {
      const configurationError = isIndonesian
        ? "Webhook chatbot belum dikonfigurasi."
        : "The chatbot webhook is not configured."
      setError(configurationError)
      setMessages((current) => [
        ...current,
        {
          id: `assistant-config-${Date.now()}`,
          sender: "assistant",
          text: configurationError,
        },
      ])
      return
    }

    setLoading(true)

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          history,
          sessionId,
          role: userRole,
          pathname: window.location.pathname,
          pageScope: pageContext.pageScope,
          pageLabel: pageContext.pageLabel,
          pageHint: localizedPageHint,
          pageSnapshot: chatbotPageSnapshot,
          pageSnapshotSummary: localizedPageSnapshotSummary,
          currentPageContext,
          pageTransition,
          currentAssistantReply: latestAssistantMessage?.text || "",
          language,
          responseLanguage: language === "en" ? "English" : "Indonesian",
          responseLanguageInstruction: language === "en"
            ? "Respond only in English, including suggested questions."
            : "Jawab hanya dalam bahasa Indonesia, termasuk pertanyaan lanjutan.",
        }),
      })

      if (!response.ok) {
        throw new Error(`Chatbot request failed (${response.status})`)
      }

      const contentType = response.headers.get("content-type") || ""
      const rawResponseBody = await response.text()
      const payload = contentType.includes("application/json")
        ? (rawResponseBody.trim() ? JSON.parse(rawResponseBody) : null)
        : rawResponseBody
      const chatbotResponse = normalizeChatbotResponse(payload)
      const reply = chatbotResponse.reply

      if (!reply) {
        throw new Error("Chatbot returned an empty response")
      }

      if (activeChatScopeKeyRef.current !== requestChatScopeKey) {
        return
      }

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          sender: "assistant",
          text: reply,
          confidence: chatbotResponse.confidence,
          sources: chatbotResponse.sources,
          suggestedQuestions: chatbotResponse.suggestedQuestions,
        },
      ])
    } catch (err) {
      if (activeChatScopeKeyRef.current !== requestChatScopeKey) {
        return
      }

      const errorMessage = normalizeChatError(err, language)
      setError(errorMessage)
      setMessages((current) => [
        ...current,
        { id: `assistant-error-${Date.now()}`, sender: "assistant", text: errorMessage },
      ])
    } finally {
      if (activeChatScopeKeyRef.current === requestChatScopeKey) {
        setLoading(false)
      }
    }
  }

  async function handleSend(event) {
    event?.preventDefault()
    await sendMessage(input)
  }

  async function handlePromptChipClick(prompt) {
    await sendMessage(prompt)
  }

  function handleClearChat() {
    clearStoredChat(chatScopeKey, chatMessagesStorageKey)
    setInput("")
    setLoading(false)
    setError("")
    setCopiedMessageId("")
    setMessages([createWelcomeChatMessage(welcomeMessageRef.current)])
    latestPageTransitionRef.current = buildPageTransition(
      currentPageContext,
      currentPageContext
    )
  }

  const panelHeightClass = extendedHeight
    ? "h-[min(760px,calc(100dvh-7.25rem))] sm:h-[min(840px,calc(100vh-1rem))]"
    : "h-[min(620px,calc(100dvh-7.25rem))] sm:h-[min(640px,calc(100vh-6rem))]"
  const panelWidthClass = expanded
    ? "w-[calc(100vw-1rem)] max-w-[54rem] sm:w-[min(54rem,calc(100vw-2rem))]"
    : "w-[calc(100vw-1.25rem)] max-w-[27rem] sm:w-[27rem]"

  return (
    <div
      className={`floating-chatbot ${open ? "floating-chatbot--open" : "floating-chatbot--closed"} ${extendedHeight ? "floating-chatbot--extended" : ""} fixed bottom-[calc(max(env(safe-area-inset-bottom),0.4rem)+4.8rem)] left-2 z-[900] transition-[opacity,transform] duration-300 ease-out sm:bottom-4 sm:left-auto sm:right-4 sm:z-[8000] ${
        !open && mobileDocked
          ? "-translate-x-[calc(100%-1.65rem)] opacity-90 sm:translate-x-0 sm:opacity-100"
          : "translate-x-0 opacity-100"
      }`}
    >
      {open ? (
        <section
          className={`flex ${panelHeightClass} ${panelWidthClass} min-h-0 flex-col overflow-hidden rounded-[1.35rem] border border-teal-200/70 bg-white shadow-[0_24px_70px_rgba(15,118,110,0.22)] transition-[width,height,max-width] duration-300 dark:border-slate-700 dark:bg-slate-950`}
        >
          <header className="shrink-0 border-b border-teal-100 bg-white/96 px-3.5 py-2.5 text-slate-900 backdrop-blur dark:border-slate-800 dark:bg-slate-950/96 dark:text-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#0f766e_0%,#13a294_100%)] text-white shadow-[0_10px_24px_rgba(15,118,110,0.28)]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 64 64"
                    className="h-7 w-7"
                    fill="none"
                  >
                    <path
                      d="M18.5 14.5h27c7.2 0 10 4.2 10 12.8v7.4c0 8.6-2.8 12.8-10 12.8H32.4L20.7 56v-8.5h-2.2c-7.2 0-10-4.2-10-12.8v-7.4c0-8.6 2.8-12.8 10-12.8Z"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x="32"
                      y="38"
                      textAnchor="middle"
                      className="fill-current text-[20px] font-black"
                    >
                      AI
                    </text>
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold leading-tight">{chatbotLayoutText.title}</p>
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {pageContext.pageLabel}
                    {pageStatusLabel ? ` - ${pageStatusLabel}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {hasConversation ? (
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    {chatbotLayoutText.clearChat}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setExtendedHeight((current) => !current)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  aria-label={extendedHeight ? chatbotLayoutText.shrinkHeight : chatbotLayoutText.extendUp}
                  title={extendedHeight ? chatbotLayoutText.shrinkHeight : chatbotLayoutText.extendUp}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    {extendedHeight ? <path d="M7 10l5 5 5-5" /> : <path d="M7 14l5-5 5 5" />}
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((current) => !current)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  aria-label={expanded ? chatbotLayoutText.collapse : chatbotLayoutText.expand}
                  title={expanded ? chatbotLayoutText.collapse : chatbotLayoutText.expand}
                >
                  {expanded ? (
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M8 3v5H3" />
                      <path d="M16 3v5h5" />
                      <path d="M8 21v-5H3" />
                      <path d="M16 21v-5h5" />
                    </svg>
                  ) : (
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M8 3H3v5" />
                      <path d="M16 3h5v5" />
                      <path d="M8 21H3v-5" />
                      <path d="M16 21h5v-5" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  aria-label={chatbotLayoutText.closeAssistant}
                  title={chatbotLayoutText.closeAssistant}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M6 6l12 12" />
                    <path d="M18 6L6 18" />
                  </svg>
                </button>
              </div>
            </div>
          </header>

          <div
            ref={chatScrollContainerRef}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-4 py-4 dark:bg-slate-950 sm:px-5"
          >
            {!hasConversation && visiblePromptChips.length ? (
              <div className="rounded-2xl border border-teal-100 bg-teal-50/45 p-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {chatbotLayoutText.quickHelp}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {visiblePromptChips.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handlePromptChipClick(prompt)}
                      className="rounded-full border border-teal-200 bg-white px-3 py-2 text-left text-xs font-semibold text-teal-800 transition hover:border-teal-300 hover:bg-teal-100 dark:border-slate-700 dark:bg-slate-950 dark:text-teal-200 dark:hover:bg-slate-900"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => {
              const isUser = message.sender === "user"

              return (
                <div key={message.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`group max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                      isUser
                        ? "bg-[linear-gradient(135deg,#0f766e_0%,#13857f_100%)] text-white"
                        : "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {!isUser ? (
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-teal-700 dark:bg-slate-800 dark:text-teal-200">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-teal-600 text-[9px] text-white">
                          AI
                        </span>
                        {chatbotLayoutText.assistant}
                      </div>
                    ) : null}
                    <div className="mb-3 whitespace-pre-wrap break-words select-text">{message.text}</div>
                    <div className={`flex ${isUser ? "justify-end" : "justify-between"} items-center gap-2`}>
                      {!isUser ? (
                        <span className="text-[11px] font-medium text-slate-400">Ask AI</span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(message.id, message.text)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          isUser
                            ? "bg-white/15 text-white hover:bg-white/25"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        aria-label={`Copy ${isUser ? "your" : "assistant"} message`}
                      >
                        {copiedMessageId === message.id ? chatbotLayoutText.copied : chatbotLayoutText.copy}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}

            {loading ? (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-300">
                  <span className="flex h-5 items-center gap-1" aria-hidden="true">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.2s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.1s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500" />
                  </span>
                  <span className="sr-only">{chatbotLayoutText.loading}</span>
                </div>
              </div>
            ) : null}

            {hasConversation && !loading && visiblePromptChips.length ? (
              <div className="space-y-2">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {chatbotLayoutText.suggestedQuestions}
                </p>
                <div className="flex flex-wrap gap-2">
                  {visiblePromptChips.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handlePromptChipClick(prompt)}
                      className="rounded-full border border-teal-200 bg-white px-3 py-2 text-left text-xs font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-950 dark:text-teal-200 dark:hover:bg-slate-900"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div ref={chatEndRef} aria-hidden="true" />
          </div>

          {error ? (
            <div className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSend} className="shrink-0 border-t border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 focus-within:border-teal-300 focus-within:ring-2 focus-within:ring-teal-100 dark:border-slate-800 dark:bg-slate-950 dark:focus-within:ring-teal-900/40">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    handleSend(event)
                  }
                }}
                rows={1}
                placeholder={chatbotLayoutText.placeholder}
                className="max-h-24 min-h-11 flex-1 resize-none border-0 bg-transparent px-3 py-2.5 text-sm text-slate-800 select-text outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#0f766e_0%,#11867e_100%)] text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300"
                aria-label={chatbotLayoutText.send}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2L11 13" />
                  <path d="M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="floating-chatbot-trigger group flex h-12 w-12 items-center justify-center rounded-full border border-white/50 bg-[linear-gradient(135deg,#0f766e_0%,#13a294_100%)] text-white shadow-[0_16px_34px_rgba(15,118,110,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_22px_48px_rgba(15,118,110,0.34)] sm:h-16 sm:w-16 sm:shadow-[0_22px_50px_rgba(15,118,110,0.34)] sm:hover:shadow-[0_28px_60px_rgba(15,118,110,0.4)]"
          aria-label={chatbotLayoutText.openAssistant}
          title={chatbotLayoutText.openAssistant} 
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="h-8 w-8 sm:h-11 sm:w-11"
            fill="none"
          >
            <path
              d="M18.5 14.5h27c7.2 0 10 4.2 10 12.8v7.4c0 8.6-2.8 12.8-10 12.8H32.4L20.7 56v-8.5h-2.2c-7.2 0-10-4.2-10-12.8v-7.4c0-8.6 2.8-12.8 10-12.8Z"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="32"
              y="38"
              textAnchor="middle"
              className="fill-current text-[20px] font-black"
            >
              AI
            </text>
          </svg>
        </button>
      )}
    </div>
  )
}
