export default function Button({
  children,
  onClick,
  loading,
  type = "button",
  className = "",
  disabled = false,
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={loading || disabled}
      className={`w-full py-3 rounded-xl text-white transition ${
        loading || disabled
          ? "bg-gray-400 cursor-not-allowed"
          : "bg-teal-600 hover:bg-teal-700"
      } ${className}`}
    >
      {loading ? "Processing..." : children}
    </button>
  )
}
