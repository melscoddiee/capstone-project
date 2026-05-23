export function getTodayInJakartaDate() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  return formatter.format(new Date())
}

export function formatIsoDateForDisplay(value) {
  if (!value) return ""

  const [year, month, day] = String(value).split("-")
  if (!year || !month || !day) return value

  return `${day}/${month}/${year}`
}
