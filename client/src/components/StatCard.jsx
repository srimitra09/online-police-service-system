const iconToneMap = {
  navy: "bg-blue-500/15 text-blue-400 ring-1 ring-blue-400/20",
  blue: "bg-blue-500/15 text-blue-400 ring-1 ring-blue-400/20",
  emerald: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/20",
  amber: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/20",
  rose: "bg-rose-500/15 text-rose-400 ring-1 ring-rose-400/20"
};

const StatCard = ({ label, value, subtitle, icon: Icon, tone = "blue" }) => (
  <div className="group rounded-2xl border border-white/10 bg-[#0F1629] p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/30 hover:shadow-glow">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="mt-2.5 text-3xl font-bold tabular-nums tracking-tight text-white">{value}</p>
        {subtitle ? <p className="mt-1.5 text-xs text-slate-400">{subtitle}</p> : null}
      </div>
      {Icon ? (
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconToneMap[tone] || iconToneMap.blue}`}>
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
    </div>
  </div>
);

export default StatCard;
