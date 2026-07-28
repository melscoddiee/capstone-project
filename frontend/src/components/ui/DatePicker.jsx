import { useEffect, useMemo, useRef, useState } from "react"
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

function clampMonthToRange(monthDate, minDate, maxDate) {
  if (minDate && monthDate.getTime() < startOfMonth(minDate).getTime()) {
    return startOfMonth(minDate)
  }
  if (maxDate && monthDate.getTime() > startOfMonth(maxDate).getTime()) {
    return startOfMonth(maxDate)
  }
  return monthDate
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
  controlsVariant = "select",
  showCloseButton = false,
  minDate = "",
  maxDate = "",
  defaultViewDate = "",
  markedDates = [],
  markerTone = "emerald",
  markerLabel = "",
  clearLabel = "",
}) {
  const { language } = usePreferences()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const selectedDate = useMemo(() => toUtcDate(value), [value])
  const minDateObj = useMemo(() => toUtcDate(minDate), [minDate])
  const maxDateObj = useMemo(() => toUtcDate(maxDate), [maxDate])
  const defaultViewObj = useMemo(() => toUtcDate(defaultViewDate), [defaultViewDate])
  const markedDateSet = useMemo(
    () => new Set(markedDates.map((date) => String(date))),
    [markedDates]
  )
  const markerColorClass = markerTone === "rose" ? "bg-rose-500" : "bg-emerald-500"
  const todayIso = getTodayInJakartaDate()
  const todayDate = useMemo(() => toUtcDate(todayIso), [todayIso])
  const baseMonth = useMemo(
    () =>
      clampMonthToRange(
        startOfMonth(selectedDate || defaultViewObj || todayDate || toUtcDate(getTodayInJakartaDate())),
        minDateObj,
        maxDateObj
      ),
    [selectedDate, defaultViewObj, todayDate, minDateObj, maxDateObj]
  )

  function isDateDisabled(date) {
    if (!date) return false
    if (minDateObj && date.getTime() < minDateObj.getTime()) return true
    if (maxDateObj && date.getTime() > maxDateObj.getTime()) return true
    return false
  }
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
  const yearOptions = useMemo(() => {
    const years = buildYearOptions(
      (selectedDate || defaultViewObj || todayDate || visibleMonth).getUTCFullYear()
    )
    return years.filter((year) => {
      if (minDateObj && year < minDateObj.getUTCFullYear()) return false
      if (maxDateObj && year > maxDateObj.getUTCFullYear()) return false
      return true
    })
  }, [selectedDate, defaultViewObj, todayDate, visibleMonth, minDateObj, maxDateObj])

  useEffect(() => {
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    window.addEventListener("mousedown", handlePointerDown)
    return () => window.removeEventListener("mousedown", handlePointerDown)
  }, [])

  useEffect(() => {
    const isDriverMobileHistoryPicker = containerClassName.includes("driver-mobile-history-picker")
    const isDriverMobileOnboardingPicker = containerClassName.includes("driver-mobile-onboarding-datepicker")
    const shouldLockMobileOverlay = isDriverMobileHistoryPicker || isDriverMobileOnboardingPicker
    if (!shouldLockMobileOverlay || typeof document === "undefined") return undefined

    document.body.classList.toggle("driver-mobile-datepicker-open", open && !disabled)

    return () => {
      document.body.classList.remove("driver-mobile-datepicker-open")
    }
  }, [containerClassName, disabled, open])

  function selectDate(nextDate) {
    if (isDateDisabled(nextDate)) return
    onChange?.({
      target: {
        value: toIsoDate(nextDate),
        name,
      },
    })
    setOpen(false)
  }

  function clearDate() {
    onChange?.({
      target: {
        value: "",
        name,
      },
    })
    setOpen(false)
  }

  function setCalendarYear(amount) {
    setVisibleMonth((current) => new Date(Date.UTC(current.getUTCFullYear() + amount, current.getUTCMonth(), 1)))
  }

  const calendarPanelClassName =
    dropdownMode === "inline"
      ? "relative mt-3 w-full rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_18px_44px_rgba(15,23,42,0.12)] dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-[0_18px_44px_rgba(0,0,0,0.26)]"
      : "absolute left-0 top-[calc(100%+8px)] z-[1200] w-[360px] max-w-[calc(100vw-2rem)] rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_24px_60px_rgba(15,23,42,0.16)] dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-[0_24px_60px_rgba(0,0,0,0.36)]"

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
        <div className={calendarPanelClassName} data-datepicker-panel>
          {showCloseButton ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="date-picker-close-button absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              aria-label="Close date picker"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
                <path d="M5 5l10 10M15 5 5 15" />
              </svg>
            </button>
          ) : null}

          <div className="flex items-center gap-2">
            <ChevronButton onClick={() => setVisibleMonth((current) => addMonths(current, -1))} />
            {controlsVariant === "stepper" ? (
              <div className="date-picker-stepper-controls min-w-0 flex-1">
                <button type="button" onClick={() => setCalendarYear(-1)} aria-label="Previous year">
                  {visibleMonth.getUTCFullYear() - 1}
                </button>
                <strong>{monthFormatter.format(visibleMonth)}</strong>
                <button type="button" onClick={() => setCalendarYear(1)} aria-label="Next year">
                  {visibleMonth.getUTCFullYear() + 1}
                </button>
              </div>
            ) : (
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
            )}
            <ChevronButton direction="right" onClick={() => setVisibleMonth((current) => addMonths(current, 1))} />
          </div>

          <p
            className={`mt-4 text-center text-sm font-semibold text-slate-900 dark:text-white ${controlsVariant === "stepper" ? "sr-only" : ""}`}
            data-datepicker-title
          >
            {monthFormatter.format(visibleMonth)}
          </p>

          <div className="mt-4 grid grid-cols-7 gap-y-2.5 text-center text-sm" data-datepicker-grid>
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
              const isOutOfRange = isDateDisabled(day)
              const isMarked = markedDateSet.has(iso)

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectDate(day)}
                  disabled={isOutOfRange}
                  data-datepicker-day
                  data-selected={isSelected ? "true" : "false"}
                  data-in-month={inMonth ? "true" : "false"}
                  data-today={isToday ? "true" : "false"}
                  data-disabled={isOutOfRange ? "true" : "false"}
                  className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-xl pb-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent ${
                    isSelected
                      ? "bg-teal-500 font-semibold text-white dark:bg-teal-500/20 dark:text-teal-100 dark:ring-1 dark:ring-teal-300/70"
                      : inMonth
                        ? "text-teal-600 hover:bg-teal-50 dark:text-slate-200 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
                        : "text-teal-200 hover:bg-slate-50 dark:text-slate-600 dark:hover:bg-slate-900"
                  } ${isToday && !isSelected ? "border border-teal-200 dark:border-teal-300/60" : ""}`}
                >
                  {day.getUTCDate()}
                  {isMarked ? (
                    <span
                      className={`absolute bottom-1 left-2 right-2 h-0.5 rounded-full ${markerColorClass}`}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>

          {clearLabel || (markerLabel && markedDateSet.size > 0) ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              {markerLabel && markedDateSet.size > 0 ? (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span className={`h-0.5 w-6 rounded-full ${markerColorClass}`} aria-hidden="true" />
                  <span>{markerLabel}</span>
                </div>
              ) : <span />}
              {clearLabel ? (
                <button
                  type="button"
                  onClick={clearDate}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-400/60 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
                >
                  {clearLabel}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
      {!error && hint ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}
