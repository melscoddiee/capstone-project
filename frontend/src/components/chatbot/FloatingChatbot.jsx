import { useEffect, useMemo, useState } from "react"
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
const HISTORY_LIMIT = 8
const BASE_WELCOME_MESSAGE =
  "Aku bisa bantu jelaskan alur halaman ini, langkah berikutnya, dan alasan kenapa status tertentu masih tertahan."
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

function normalizeChatError(error) {
  const message = String(error?.message || error || "").trim()
  if (!message) {
    return "Chatbot sedang tidak tersedia saat ini."
  }

  if (message.includes("The string did not match the expected pattern")) {
    return "Chatbot belum bisa memproses permintaan ini. Coba lagi sebentar atau gunakan salah satu pertanyaan panduan di bawah."
  }

  if (message.includes("Failed to fetch")) {
    return "Chatbot belum dapat terhubung ke server saat ini. Coba lagi sebentar."
  }

  return message
}

function getResponseText(payload) {
  if (!payload) return ""
  if (typeof payload === "string") return payload
  if (Array.isArray(payload)) return getResponseText(payload[0])

  const text = payload.reply || payload.text || payload.output || ""
  return typeof text === "string" ? sanitizeChatText(text) : sanitizeChatText(JSON.stringify(text))
}

function buildNoReplyFallback(pageContext, pageSnapshot) {
  const pageLabel = pageContext?.pageLabel || "halaman ini"
  const nextRecommendedStep = String(
    pageSnapshot?.pageData?.nextRecommendedStep || ""
  ).trim()
  const visibleActions = Array.isArray(pageSnapshot?.visibleActions)
    ? pageSnapshot.visibleActions.filter(Boolean).slice(0, 3)
    : []

  if (nextRecommendedStep) {
    return `Aku belum menerima jawaban otomatis untuk ${pageLabel}. Untuk sementara, kamu bisa lanjut dengan ${nextRecommendedStep}.`
  }

  if (visibleActions.length) {
    return `Aku belum menerima jawaban otomatis untuk ${pageLabel}. Untuk sementara, coba cek aksi berikut di halaman ini: ${visibleActions.join(", ")}.`
  }

  return `Aku belum menerima jawaban otomatis untuk ${pageLabel}. Coba gunakan pertanyaan panduan di bawah atau cek status yang terlihat di halaman ini.`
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

function buildWelcomeMessage(pageContext, pageSnapshot) {
  const pageLabel = pageContext?.pageLabel || "halaman ini"
  const status = String(pageSnapshot?.pageState?.status || "").trim()
  const statusText = status ? ` Status saat ini: ${status.replace(/_/g, " ")}.` : ""

  const messageByScope = {
    auth_login: `Aku bisa bantu jelaskan cara login, kenapa akun belum masuk dashboard utama, dan apa arti pending approval di ${pageLabel}.${statusText}`,
    auth_register_driver: `Aku bisa bantu jelaskan alur daftar driver, field yang wajib diisi, dan langkah onboarding setelah akun dibuat di ${pageLabel}.${statusText}`,
    auth_register_vendor: `Aku bisa bantu jelaskan alur daftar vendor, kesiapan dokumen, dan langkah setelah akun vendor dibuat di ${pageLabel}.${statusText}`,
    auth_register_procurement: `Aku bisa bantu jelaskan alur daftar procurement staff, approval account, dan langkah setelah akun dibuat di ${pageLabel}.${statusText}`,
    pending_onboarding: `Aku bisa bantu cek apa yang masih kurang di onboarding ini, dokumen wajib, dan kapan akun siap di-submit untuk review.${statusText}`,
    waiting_approval: `Aku bisa bantu jelaskan kenapa akun masih menunggu review, arti status approval, dan kapan kamu perlu revisi data.${statusText}`,
    vendor_documents: `Aku bisa bantu jelaskan dokumen vendor yang wajib, alasan verifikasi belum siap, dan langkah setelah dokumen lengkap.${statusText}`,
    procurement_vendor_detail: `Aku bisa bantu jelaskan apa yang perlu procurement review pada vendor ini, arti status evaluasi, dan batasan recommendation saat ini.${statusText}`,
  }

  return messageByScope[pageContext?.pageScope] || `${BASE_WELCOME_MESSAGE} Fokus saat ini: ${pageLabel}.${statusText}`
}

function buildChatScopeKey(user, userRole, pageScope, pathname) {
  const userIdentity =
    user?.id ||
    user?.email ||
    user?.username ||
    user?.phone_number ||
    user?.requested_email ||
    "anonymous"

  return `${CHAT_SESSION_STORAGE_KEY_PREFIX}:${userRole}:${userIdentity}:${pageScope || "unknown-page"}:${pathname || "/"}`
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

function getPromptPreset(pageScope) {
  return PROMPT_PRESETS_BY_SCOPE[pageScope] || {
    starters: DEFAULT_STARTER_PROMPTS,
    followUps: DEFAULT_FOLLOW_UP_PROMPTS,
  }
}

function uniquePrompts(prompts) {
  return [...new Set(prompts.filter(Boolean))]
}

function getDynamicFollowUpPrompts(pageScope, assistantText, fallbackPrompts) {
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
  const { language, t } = usePreferences()
  const location = useLocation()
  const { pageContext, pageSnapshot, pageSnapshotSummary } = usePageSnapshot()
  const webhookUrl = resolveWebhookUrl()
  const userRole = resolveViewerRole(user, pageContext.pageScope)
  const isIndonesian = language === "id"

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
    () => buildWelcomeMessage(pageContext, pageSnapshot),
    [pageContext, pageSnapshot]
  )
  const chatScopeKey = useMemo(
    () =>
      buildChatScopeKey(
        user,
        userRole,
        pageContext.pageScope,
        location.pathname
      ),
    [location.pathname, pageContext.pageScope, user, userRole]
  )
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [copiedMessageId, setCopiedMessageId] = useState("")
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      sender: "assistant",
      text: welcomeMessage,
    },
  ])
  const promptPreset = useMemo(
    () => getPromptPreset(pageContext.pageScope),
    [pageContext.pageScope]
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

    return getDynamicFollowUpPrompts(
      pageContext.pageScope,
      latestAssistantMessage?.text,
      followUpPrompts
    )
  }, [
    followUpPrompts,
    hasConversation,
    latestAssistantMessage?.text,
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
    setOpen(false)
    setInput("")
    setLoading(false)
    setError("")
    setCopiedMessageId("")
    setMessages([
      {
        id: "welcome",
        sender: "assistant",
        text: welcomeMessage,
      },
    ])
  }, [chatScopeKey, welcomeMessage])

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
      setError("Unable to copy chat message right now.")
    }
  }

  async function sendMessage(nextMessage) {
    const message = String(nextMessage || "").trim()
    if (!message || loading) return

    const sessionId = resolveChatSessionId(chatScopeKey)
    const history = buildHistoryPayload(messages)

    setInput("")
    setError("")
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, sender: "user", text: message },
    ])

    if (!webhookUrl) {
      setError("Chatbot webhook is not configured.")
      setMessages((current) => [
        ...current,
        {
          id: `assistant-config-${Date.now()}`,
          sender: "assistant",
          text: "Chatbot webhook is not configured.",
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
          pageHint: pageContext.pageHint,
          pageSnapshot,
          pageSnapshotSummary,
          currentAssistantReply: latestAssistantMessage?.text || "",
          language,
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
      const reply = getResponseText(payload)

      if (!reply) {
        throw new Error("Chatbot returned an empty response")
      }

      setMessages((current) => [
        ...current,
        { id: `assistant-${Date.now()}`, sender: "assistant", text: sanitizeChatText(reply) },
      ])
    } catch (err) {
      const errorMessage = normalizeChatError(err)
      setError(errorMessage)
      setMessages((current) => [
        ...current,
        { id: `assistant-error-${Date.now()}`, sender: "assistant", text: errorMessage },
      ])
    } finally {
      setLoading(false)
    }
  }

  async function handleSend(event) {
    event?.preventDefault()
    await sendMessage(input)
  }

  async function handlePromptChipClick(prompt) {
    await sendMessage(prompt)
  }

  return (
    <div className="fixed bottom-20 right-3 z-[10000] sm:bottom-5 sm:right-5">
      {open ? (
        <section className="flex h-[min(620px,calc(100vh-6rem))] w-[calc(100vw-1.25rem)] max-w-[25rem] flex-col overflow-hidden rounded-[2rem] border border-teal-200/80 bg-white shadow-[0_28px_80px_rgba(15,118,135,0.22)] sm:w-[25rem]">
          <header className="relative overflow-hidden border-b border-teal-200 bg-[linear-gradient(135deg,#0f766e_0%,#0f9b8e_55%,#8ce3d7_160%)] px-5 py-4 text-white">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_40%)]" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/90 backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-emerald-300" />
                  {chatbotLayoutText.badge}
                </div>
                <p className="mt-3 text-lg font-semibold">{chatbotLayoutText.title}</p>
                <p className="mt-1 text-sm text-teal-50">{pageContext.pageLabel}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
                  <span className="rounded-full border border-white/15 bg-white/12 px-2.5 py-1 text-white/90">
                    {userRole.replace(/_/g, " ")}
                  </span>
                  {pageStatusLabel ? (
                    <span className="rounded-full border border-white/15 bg-white/12 px-2.5 py-1 text-white/90">
                      {pageStatusLabel}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/8 text-lg font-semibold text-white transition hover:bg-white/16"
                aria-label={chatbotLayoutText.closeAssistant}
              >
                X
              </button>
            </div>
          </header>

          {/* <div className="border-b border-teal-100 bg-[linear-gradient(180deg,#f0fffb_0%,#ffffff_100%)] px-4 py-3">
            <p className="text-xs leading-5 text-slate-600">
              Aku membaca konteks halaman ini supaya jawabannya lebih spesifik ke workflow yang sedang kamu buka.
            </p>
          </div> */}

          <div className="flex-1 space-y-4 overflow-y-auto bg-[#f8fffe] px-4 py-4 dark:bg-slate-950">
            {!hasConversation && visiblePromptChips.length ? (
              <div className="rounded-[1.5rem] border border-teal-100 bg-white/90 p-3 shadow-[0_12px_30px_rgba(15,23,42,0.05)] dark:border-slate-700 dark:bg-slate-900">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {chatbotLayoutText.quickHelp}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {visiblePromptChips.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handlePromptChipClick(prompt)}
                      className="rounded-full border border-teal-200 bg-teal-50/70 px-3 py-2 text-left text-xs font-semibold text-teal-800 transition hover:border-teal-300 hover:bg-teal-100"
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
                    className={`group max-w-[86%] rounded-[1.6rem] px-4 py-3 text-sm leading-6 shadow-[0_14px_30px_rgba(15,23,42,0.06)] ${
                      isUser
                        ? "bg-[linear-gradient(135deg,#0f766e_0%,#13857f_100%)] text-white"
                        : "border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {!isUser ? (
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-600">
                        {chatbotLayoutText.assistant}
                      </p>
                    ) : null}
                    <div className="mb-3 whitespace-pre-wrap break-words select-text">{message.text}</div>
                    <div className={`flex ${isUser ? "justify-end" : "justify-between"} items-center gap-2`}>
                      {!isUser ? (
                        <span className="text-[11px] font-medium text-slate-400">{pageContext.pageLabel}</span>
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
                <div className="rounded-[1.4rem] border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 shadow-[0_12px_24px_rgba(15,23,42,0.05)]">
                  Menyusun jawaban berdasarkan context halaman...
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
                      className="rounded-full border border-teal-200 bg-white px-3 py-2 text-left text-xs font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-3">
            <div className="rounded-[1.4rem] border border-teal-100 bg-slate-50/70 p-2">
              <div className="flex items-end gap-2">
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
                  className="max-h-24 min-h-11 flex-1 resize-none rounded-[1rem] border border-white bg-white px-3 py-2.5 text-sm text-slate-800 select-text outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="min-h-11 rounded-[1rem] bg-[linear-gradient(135deg,#0f766e_0%,#11867e_100%)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {chatbotLayoutText.send}
                </button>
              </div>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex h-14 w-14 items-center justify-center rounded-full border border-white/40 bg-[linear-gradient(135deg,#0f766e_0%,#0f9b8e_100%)] text-white shadow-[0_22px_50px_rgba(15,118,110,0.32)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_60px_rgba(15,118,110,0.38)]"
          aria-label={chatbotLayoutText.openAssistant}
          title={chatbotLayoutText.openAssistant} 
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
            <path d="M8 10h8" />
            <path d="M8 14h5" />
          </svg>
        </button>
      )}
    </div>
  )
}
