export default function UploadBox({ label, onChange, file }) {
  const handlePreview = (e) => {
    e.preventDefault()
    if (!file) return

    const url = URL.createObjectURL(file)
    window.open(url, "_blank")
  }

  const handleDownload = (e) => {
    e.preventDefault()
    if (!file) return

    const url = URL.createObjectURL(file)

    const link = document.createElement("a")
    link.href = url
    link.download = file.name
    link.click()
  }

  return (
    <label className="border-2 border-dashed border-gray-300 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer hover:border-teal-500 transition">

      <div className="text-gray-400 text-3xl mb-2">⬆️</div>

      <p className="text-teal-700 font-medium">{label}</p>

      {file ? (
        <>
          {/* FILE NAME (CLICK = PREVIEW) */}
          <p
            className="text-sm text-green-600 mt-2 underline cursor-pointer"
            onClick={handlePreview}
          >
            {file.name}
          </p>

          {/* PREVIEW IMAGE */}
          {file.type.startsWith("image/") && (
            <img
              src={URL.createObjectURL(file)}
              alt="preview"
              className="mt-3 w-24 h-24 object-cover rounded-lg border"
            />
          )}

          {/* DOWNLOAD BUTTON */}
          <button
            type="button"
            onClick={handleDownload}
            className="mt-3 text-xs bg-teal-600 text-white px-3 py-1 rounded hover:bg-teal-700"
          >
            Download
          </button>
        </>
      ) : (
        <p className="text-sm text-gray-400">
          PDF, JPG up to 5MB
        </p>
      )}

      {/* INPUT FILE */}
      <input
        type="file"
        className="hidden"
        onChange={(e) => onChange(e.target.files[0])}
      />
    </label>
  )
}

