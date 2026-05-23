import DashboardIcon from "../layout/DashboardIcon"

export default function ApprovalRedirectScreen({
  title = "Account approved",
  message = "Your workspace is being prepared. Redirecting you now...",
}) {
  return (
    <section className="overflow-hidden rounded-[32px] bg-[linear-gradient(135deg,#0f7b8a_0%,#0b5f73_100%)] px-6 py-12 text-white shadow-[0_22px_60px_rgba(15,118,135,0.24)] lg:px-8 lg:py-14">
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <span className="inline-flex h-20 w-20 items-center justify-center rounded-[28px] border border-white/15 bg-white/12 shadow-[0_18px_45px_rgba(15,23,42,0.18)] backdrop-blur">
          <DashboardIcon name="check" className="h-9 w-9" />
        </span>

        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-white/68">
          Access Updated
        </p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight lg:text-4xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/82 lg:text-base">{message}</p>

        <div className="mt-8 flex items-center gap-3 rounded-full border border-white/12 bg-white/10 px-5 py-3 text-sm font-medium text-white/88 backdrop-blur">
          <span className="inline-flex h-3 w-3 animate-pulse rounded-full bg-emerald-300" />
          Opening driver workspace
        </div>
      </div>
    </section>
  )
}
