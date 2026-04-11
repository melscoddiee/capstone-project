export default function Input({
  placeholder,
  type = "text",
  onChange,
  value,
  className = "",
  ...props
}) {
  return (
    <input
      type={type}
      placeholder={placeholder}
      onChange={onChange}
      value={value}
      className={`w-full px-4 py-3 rounded-xl border border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-400 ${className}`}
      {...props}
    />
  )
}
