import { useEffect, useMemo, useState } from "react"
import { useLocation } from "react-router-dom"
import { useAuth } from "../../hooks/useAuth"
import { usePreferences } from "../../hooks/usePreferences"

const HIDDEN_PATH_PREFIXES = [
  "/login",
  "/register",
  "/reset-password",
]
const CHAT_SESSION_STORAGE_KEY_PREFIX = "w4c-chat-session-id"
const HISTORY_LIMIT = 8
const WELCOME_MESSAGE =
  "Hi, I can help with Waste4Change workflows. Ask me about routes, drivers, monitoring, or history."

function getResponseText(payload) {
  if (!payload) return ""
  if (typeof payload === "string") return payload
  if (Array.isArray(payload)) return getResponseText(payload[0])

  const text = payload.reply || payload.text || payload.output || ""
  return typeof text === "string" ? text : JSON.stringify(text)
}

function resolveWebhookUrl() {
  const configuredWebhookUrl = import.meta.env.VITE_CHATBOT_WEBHOOK_URL?.trim()

  if (typeof window !== "undefined") {
    if (!configuredWebhookUrl) {
      return `${window.location.origin}/n8n/webhook/chatbot-help`
    }

    try {
      const parsedUrl = new URL(configuredWebhookUrl)
      const isLocalN8n =
        ["localhost", "127.0.0.1"].includes(parsedUrl.hostname) &&
        parsedUrl.port === "5678"

      if (isLocalN8n) {
        return `${window.location.origin}/n8n${parsedUrl.pathname}${parsedUrl.search}`
      }
    } catch {
      if (configuredWebhookUrl.startsWith("/")) {
        return configuredWebhookUrl
      }
    }

    return configuredWebhookUrl
  }

  return configuredWebhookUrl || "http://localhost:5678/webhook/chatbot-help"
}

function createSessionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }

  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function buildChatScopeKey(user, userRole) {
  const userIdentity =
    user?.id ||
    user?.email ||
    user?.username ||
    user?.phone_number ||
    user?.requested_email ||
    "anonymous"

  return `${CHAT_SESSION_STORAGE_KEY_PREFIX}:${userRole}:${userIdentity}`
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

export default function FloatingChatbot() {
  const { user } = useAuth()
  const { language } = usePreferences()
  const location = useLocation()
  const webhookUrl = resolveWebhookUrl()
  const userRole = user?.role || user?.requested_role || "user"
  const chatScopeKey = useMemo(() => buildChatScopeKey(user, userRole), [user, userRole])
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      sender: "assistant",
      text: WELCOME_MESSAGE,
    },
  ])

  const shouldHide = useMemo(() => {
    if (!user) return true
    return HIDDEN_PATH_PREFIXES.some((path) => location.pathname.startsWith(path))
  }, [location.pathname, user])

  useEffect(() => {
    setOpen(false)
    setInput("")
    setLoading(false)
    setError("")
    setMessages([
      {
        id: "welcome",
        sender: "assistant",
        text: WELCOME_MESSAGE,
      },
    ])
  }, [chatScopeKey])

  if (shouldHide) return null

  async function handleSend(event) {
    event?.preventDefault()
    const message = input.trim()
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
          language,
        }),
      })

      if (!response.ok) {
        throw new Error(`Chatbot request failed (${response.status})`)
      }

      const contentType = response.headers.get("content-type") || ""
      const payload = contentType.includes("application/json")
        ? await response.json()
        : await response.text()
      const reply = getResponseText(payload) || "I received your message, but there was no reply content."

      setMessages((current) => [
        ...current,
        { id: `assistant-${Date.now()}`, sender: "assistant", text: reply },
      ])
    } catch (err) {
      const errorMessage = err.message || "Chatbot is unavailable right now."
      setError(errorMessage)
      setMessages((current) => [
        ...current,
        { id: `assistant-error-${Date.now()}`, sender: "assistant", text: errorMessage },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed bottom-20 right-3 z-[10000] sm:bottom-5 sm:right-5">
      {open ? (
        <section className="flex h-[min(560px,calc(100vh-7rem))] w-[calc(100vw-1.5rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-2xl sm:w-96">
          <header className="flex items-center justify-between gap-3 bg-teal-700 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Waste4Change Assistant</p>
              <p className="text-xs text-teal-100">{userRole} help</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-lg font-semibold text-white transition hover:bg-white/10"
              aria-label="Close assistant"
            >
              -
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3 py-3">
            {messages.map((message) => {
              const isUser = message.sender === "user"
              return (
                <div key={message.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-5 shadow-sm ${
                      isUser
                        ? "bg-teal-700 text-white"
                        : "border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              )
            })}

            {loading ? (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm">
                  Thinking...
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
                placeholder="Ask for help..."
                className="max-h-24 min-h-11 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="min-h-11 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Send
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-teal-800"
          aria-label="Open Waste4Change Assistant"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-teal-700">?</span>
          <span className="hidden sm:inline">Help</span>
        </button>
      )}
    </div>
  )
}
