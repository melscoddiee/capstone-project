import logo from "../../assets/images/logo.jpg"

export default function RoleMobileShell({
  greeting,
  title,
  subtitle,
  backgroundImage,
  children,
  navItems = [],
  activeNav = "Route",
  onNavChange,
}) {
  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 text-white/80">
          <p className="text-2xl font-semibold">{title}</p>
          <p className="mt-1 text-sm text-white/60">{subtitle}</p>
        </div>

        <div className="mx-auto max-w-[430px] rounded-[38px] border border-white/10 bg-[#121A1C] p-3 shadow-2xl shadow-black/40">
          <div className="overflow-hidden rounded-[30px] bg-[#F5F8FB]">
            <div className="border-b border-slate-200 bg-white px-4 py-4">
              <div className="flex items-center gap-3">
                <img src={logo} alt="Waste4Change" className="h-10 w-24 object-contain" />
              </div>

              <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 shadow-sm">
                <p className="text-xl font-semibold text-slate-800">{greeting}</p>
              </div>
            </div>

            <div
              className="relative min-h-[620px] bg-cover bg-center"
              style={backgroundImage ? { backgroundImage: `url(${backgroundImage})` } : undefined}
            >
              <div className="absolute inset-0 bg-gradient-to-b from-slate-900/10 via-white/10 to-white/90" />

              <div className="relative px-4 pb-24 pt-4">
                {children}
              </div>

              {navItems.length > 0 && (
                <div className="absolute inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur">
                  <div className="grid grid-cols-4 gap-2">
                    {navItems.map((item) => {
                      const active = item.label === activeNav

                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onNavChange?.(item.label)}
                          className={`rounded-2xl px-2 py-2 text-center transition ${
                            active ? "bg-teal-50 text-teal-700" : "text-slate-500"
                          }`}
                        >
                          <p className="text-xl leading-none">{item.icon}</p>
                          <p className="mt-1 text-[11px] font-semibold">{item.label}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
