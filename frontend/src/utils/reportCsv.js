function csvCell(value) {
  const normalized = value === undefined || value === null ? "" : String(value)
  return `"${normalized.replaceAll('"', '""')}"`
}

export function downloadReportCsv({ filename, columns, rows }) {
  const header = columns.map((column) => csvCell(column.label)).join(",")
  const body = rows.map((row) =>
    columns
      .map((column) => csvCell(column.csvValue ? column.csvValue(row) : row[column.key]))
      .join(",")
  )
  const blob = new Blob(["\uFEFF", [header, ...body].join("\r\n")], {
    type: "text/csv;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
