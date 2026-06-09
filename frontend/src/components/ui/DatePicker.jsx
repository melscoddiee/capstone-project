import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Select from "./Select"
import { usePreferences } from "../../hooks/usePreferences"
import { formatIsoDateForDisplay, getTodayInJakartaDate } from "../../lib/date"

const DAY_LABELS = {
  en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  id: ["Mg", "Sn", "Sl", "Rb", "Km", "Jm", "Sb"],
}

function ChevronButton({ direction = "left", onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-teal-300/70 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
    >
      <svg
        viewBox="0 0 20 20"
        className={`h-5 w-5 ${direction === "right" ? "rotate-180" : ""}`}
        aria-hidden="true"
      >
        <path
          d="M11.78 4.97a.75.75 0 0 1 0 1.06L7.81 10l3.97 3.97a.75.75 0 1 1-1.06 1.06l-4.5-4.5a.75.75 0 0 1 0-1.06l4.5-4.5a.75.75 0 0 1 1.06 0Z"
          fill="currentColor"
        />
      </svg>
    </button>
  )
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M6 2.75a.75.75 0 0 1 1.5 0V4h5V2.75a.75.75 0 0 1 1.5 0V4h.75A2.25 2.25 0 0 1 17 6.25v8.5A2.25 2.25 0 0 1 14.75 17h-9.5A2.25 2.25 0 0 1 3 14.75v-8.5A2.25 2.25 0 0 1 5.25 4H6V2.75ZM4.5 8v6.75c0 .41.34.75.75.75h9.5c.41 0 .75-.34.75-.75V8h-11Z"
        fill="currentColor"
      />
    </svg>
  )
}

function toUtcDate(value) {
  if (!value) return null
  const [year, month, day] = String(value).split("-").map(Number)
  if (!year || !month || !day) return null
  return new Date(Date.UTC(year, month - 1, day))
}

function toIsoDate(date) {
  if (!date) return ""
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-")
}

function startOfMonth(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

function addMonths(date, amount) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1))
}

function buildCalendarDays(monthDate) {
  const firstDay = startOfMonth(monthDate)
  const startOffset = firstDay.getUTCDay()
  const startDate = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth(), 1 - startOffset))

  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(startDate)
    day.setUTCDate(startDate.getUTCDate() + index)
    return day
  })
}

function buildYearOptions(anchorYear) {
  const startYear = Math.max(1900, anchorYear - 75)
  const endYear = anchorYear + 75

  return Array.from({ length: endYear - startYear + 1 }, (_, index) => startYear + index)
}

export default function DatePicker({
  value,
  onChange,
  className = "",
  containerClassName = "",
  placeholder = "dd/mm/yyyy",
  disabled = false,
  error = "",
  hint = "",
  name,
  dropdownMode = "popover",
}) {
  const { language } = usePreferences()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const panelRef = useRef(null)
  const [popoverStyle, setPopoverStyle] = useState({})
  const selectedDate = useMemo(() => toUtcDate(value), [value])
  const todayIso = getTodayInJakartaDate()
  const todayDate = useMemo(() => toUtcDate(todayIso), [todayIso])
  const baseMonth = useMemo(
    () => startOfMonth(selectedDate || todayDate || toUtcDate(getTodayInJakartaDate())),
    [selectedDate, todayDate]
  )
  const [visibleMonth, setVisibleMonth] = useState(baseMonth)
  const days = useMemo(() => buildCalendarDays(visibleMonth), [visibleMonth])
  const dayLabels = DAY_LABELS[language] || DAY_LABELS.en
  const monthFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [language]
  )
  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) =>
        new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-US", {
          month: "long",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(2026, index, 1)))
      ),
    [language]
  )
  const yearOptions = useMemo(
    () => buildYearOptions((selectedDate || todayDate || visibleMonth).getUTCFullYear()),
    [selectedDate, todayDate, visibleMonth]
  )

  useEffect(() => {
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    window.addEventListener("mousedown", handlePointerDown)
    return () => window.removeEventListener("mousedown", handlePointerDown)
  }, [])

  function selectDate(nextDate) {
    onChange?.({
      target: {
        value: toIsoDate(nextDate),
        name,
      },
    })
    setOpen(false)
  }

  const updatePopoverPosition = useCallback(() => {
    if (dropdownMode === "inline" || !containerRef.current || typeof window === "undefined") {
      return
    }

    const rect = containerRef.current.getBoundingClientRect()
    const panelWidth = Math.min(360, window.innerWidth - 32)
    const panelHeight = panelRef.current?.offsetHeight || 384
    const viewportPadding = 16
    const topGuard = 96
    const belowTop = rect.bottom + 8
    const aboveTop = rect.top - panelHeight - 8
    const hasRoomBelow = belowTop + panelHeight <= window.innerHeight - viewportPadding
    const nextTop = hasRoomBelow
      ? Math.max(topGuard, belowTop)
      : Math.max(topGuard, Math.min(aboveTop, window.innerHeight - panelHeight - viewportPadding))
    const nextLeft = Math.min(
      Math.max(viewportPadding, rect.right - panelWidth),
      window.innerWidth - panelWidth - viewportPadding
    )

    setPopoverStyle({
      left: `${nextLeft}px`,
      top: `${nextTop}px`,
      width: `${panelWidth}px`,
    })
  }, [dropdownMode])

  useEffect(() => {
    if (!open || dropdownMode === "inline") return undefined

    updatePopoverPosition()
    window.addEventListener("resize", updatePopoverPosition)
    window.addEventListener("scroll", updatePopoverPosition, true)

    return () => {
      window.removeEventListener("resize", updatePopoverPosition)
      window.removeEventListener("scroll", updatePopoverPosition, true)
    }
  }, [dropdownMode, open, updatePopoverPosition])

  const calendarPanelClassName =
    dropdownMode === "inline"
      ? "mt-3 w-full rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_18px_44px_rgba(15,23,42,0.12)] dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-[0_18px_44px_rgba(0,0,0,0.26)]"
      : "fixed z-[1200] max-w-[calc(100vw-2rem)] rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_24px_60px_rgba(15,23,42,0.16)] dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-[0_24px_60px_rgba(0,0,0,0.36)]"

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setVisibleMonth(baseMonth)
          setOpen((current) => !current)
        }}
        className={`flex w-full items-center justify-between gap-3 rounded-[4px] border bg-white px-4 py-2.5 text-left text-sm font-medium text-slate-700 outline-none transition disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
          error
            ? "border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-400/20"
            : "border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:focus:border-teal-300 dark:focus:ring-teal-400/20"
        } ${className}`}
      >
        <span className={value ? "text-slate-900 dark:text-slate-100" : "text-slate-400 dark:text-slate-500"}>
          {value ? formatIsoDateForDisplay(value) : placeholder}
        </span>
        <span className="text-teal-500 dark:text-teal-200">
          <CalendarIcon />
        </span>
      </button>

      {open && !disabled ? (
        <div
          ref={panelRef}
          className={calendarPanelClassName}
          style={dropdownMode === "inline" ? undefined : popoverStyle}
        >
          <div className="flex items-center gap-2">
            <ChevronButton onClick={() => setVisibleMonth((current) => addMonths(current, -1))} />
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_120px] gap-2">
              <Select
                value={String(visibleMonth.getUTCMonth())}
                onChange={(event) =>
                  setVisibleMonth(
                    new Date(
                      Date.UTC(
                        visibleMonth.getUTCFullYear(),
                        Number(event.target.value),
                        1
                      )
                    )
                  )
                }
                className="min-w-0 rounded-2xl px-3 py-2 text-sm font-semibold"
              >
                {monthOptions.map((month, index) => (
                  <option key={month} value={String(index)}>
                    {month}
                  </option>
                ))}
              </Select>
              <Select
                value={String(visibleMonth.getUTCFullYear())}
                onChange={(event) =>
                  setVisibleMonth(
                    new Date(
                      Date.UTC(
                        Number(event.target.value),
                        visibleMonth.getUTCMonth(),
                        1
                      )
                    )
                  )
                }
                className="min-w-0 rounded-2xl px-3 py-2 text-sm font-semibold"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </Select>
            </div>
            <ChevronButton direction="right" onClick={() => setVisibleMonth((current) => addMonths(current, 1))} />
          </div>

          <p className="mt-4 text-center text-sm font-semibold text-slate-900 dark:text-white">
            {monthFormatter.format(visibleMonth)}
          </p>

          <div className="mt-4 grid grid-cols-7 gap-y-2.5 text-center text-sm">
            {dayLabels.map((label) => (
              <span key={label} className="text-slate-500 dark:text-slate-400">
                {label}
              </span>
            ))}

            {days.map((day) => {
              const iso = toIsoDate(day)
              const inMonth = day.getUTCMonth() === visibleMonth.getUTCMonth()
              const isSelected = value === iso
              const isToday = todayDate && iso === toIsoDate(todayDate)

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectDate(day)}
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-sm transition ${
                    isSelected
                      ? "bg-teal-500 font-semibold text-white dark:bg-teal-500/20 dark:text-teal-100 dark:ring-1 dark:ring-teal-300/70"
                      : inMonth
                        ? "text-teal-600 hover:bg-teal-50 dark:text-slate-200 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
                        : "text-teal-200 hover:bg-slate-50 dark:text-slate-600 dark:hover:bg-slate-900"
                  } ${isToday && !isSelected ? "border border-teal-200 dark:border-teal-300/60" : ""}`}
                >
                  {day.getUTCDate()}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
      {!error && hint ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}
