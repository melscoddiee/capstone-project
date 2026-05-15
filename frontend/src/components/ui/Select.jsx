import { Children, isValidElement, useEffect, useMemo, useRef, useState } from "react"

function ChevronIcon({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`h-5 w-5 text-slate-500 transition ${open ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.18l3.71-3.95a.75.75 0 1 1 1.1 1.02l-4.25 4.52a.75.75 0 0 1-1.1 0L5.21 8.25a.75.75 0 0 1 .02-1.04Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function Select({
  children,
  onChange,
  value,
  className = "",
  containerClassName = "",
  disabled = false,
  placeholder = "",
  error = "",
  hint = "",
  name,
  ...props
}) {
  const [open, setOpen] = useState(false)
  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState(value ?? "")
  const containerRef = useRef(null)
  const listRef = useRef(null)
  const didAutoScrollRef = useRef(false)
  const selectedValue = isControlled ? value : internalValue

  const options = useMemo(
    () =>
      Children.toArray(children)
        .filter((child) => isValidElement(child) && child.type === "option")
        .map((child) => ({
          value: child.props.value ?? "",
          label: child.props.children,
          disabled: Boolean(child.props.disabled),
        })),
    [children]
  )

  const selectedOption = useMemo(
    () => options.find((option) => String(option.value) === String(selectedValue)) || null,
    [options, selectedValue]
  )

  const placeholderOption = options.find((option) => option.value === "")
  const displayLabel =
    selectedOption?.label || placeholder || placeholderOption?.label || ""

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
    if (!open || !listRef.current || didAutoScrollRef.current) return

    const frame = window.requestAnimationFrame(() => {
      const activeOption = listRef.current?.querySelector("[data-active='true']")
      activeOption?.scrollIntoView({ block: "center" })
      didAutoScrollRef.current = true
    })

    return () => window.cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) {
      didAutoScrollRef.current = false
    }
  }, [open])

  function handleSelect(nextValue) {
    setOpen(false)
    if (!isControlled) {
      setInternalValue(nextValue)
    }
    onChange?.({
      target: {
        value: nextValue,
        name,
      },
    })
  }

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`flex w-full items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3 text-left text-sm text-slate-700 outline-none transition disabled:cursor-not-allowed disabled:opacity-60 ${
          error
            ? "border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
            : "border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        } ${className}`}
        {...props}
      >
        <span className={`block truncate ${selectedOption ? "text-slate-700" : "text-slate-400"}`}>
          {displayLabel}
        </span>
        <ChevronIcon open={open} />
      </button>

      {open && !disabled ? (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.12)]">
          <div ref={listRef} className="max-h-72 overflow-y-auto overscroll-contain py-2">
            {options.map((option) => {
              const active = String(option.value) === String(selectedValue)
              return (
                <button
                  key={`${name || "select"}-${option.value}`}
                  type="button"
                  disabled={option.disabled}
                  onClick={() => handleSelect(option.value)}
                  data-active={active ? "true" : "false"}
                  className={`flex w-full items-center px-4 py-3 text-left text-sm transition ${
                    active
                      ? "bg-teal-50 font-semibold text-teal-700"
                      : "text-slate-700 hover:bg-slate-50"
                  } ${option.disabled ? "cursor-not-allowed opacity-50" : ""}`}
                >
                  <span className="truncate">{option.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
      {!error && hint ? <p className="mt-2 text-sm text-slate-500">{hint}</p> : null}
    </div>
  )
}
