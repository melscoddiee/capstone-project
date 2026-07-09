export function getTodayInJakartaDate() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  return formatter.format(new Date())
}

// Sensible starting month for a date-of-birth picker so it does not open on the
// current (future-feeling) month and force the user to scroll back decades.
export function getDefaultBirthdateView(yearsAgo = 25) {
  const [year] = getTodayInJakartaDate().split("-")
  const anchorYear = Number(year) - yearsAgo
  return `${anchorYear}-01-01`
}

// True when an ISO date string (yyyy-mm-dd) is strictly after today (Jakarta).
export function isFutureIsoDate(value) {
  if (!value) return false
  return String(value) > getTodayInJakartaDate()
}

export function formatIsoDateForDisplay(value) {
  if (!value) return ""

  const [year, month, day] = String(value).split("-")
  if (!year || !month || !day) return value

  return `${day}/${month}/${year}`
}
