const SectionCard = ({ title, subtitle, children, action, className = "" }) => (
  <section className={`rounded-2xl border border-white/10 bg-[#0F1629] p-6 shadow-card ${className}`}>
    {(title || subtitle || action) ? (
      <div className="mb-5 flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {title ? <h2 className="text-base font-semibold text-white">{title}</h2> : null}
          {subtitle ? <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    ) : null}
    {children}
  </section>
);

export default SectionCard;
