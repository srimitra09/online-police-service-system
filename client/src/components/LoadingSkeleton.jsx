const LoadingSkeleton = ({ rows = 4 }) => (
  <div className="space-y-4 animate-pulse">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-28 rounded-2xl border border-white/10 bg-[#0F1629] p-5">
          <div className="h-3 w-24 rounded bg-white/10" />
          <div className="mt-4 h-7 w-16 rounded bg-white/10" />
        </div>
      ))}
    </div>
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0F1629] p-6">
      <div className="h-4 w-40 rounded bg-white/10" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-12 w-full rounded-xl bg-white/5" />
      ))}
    </div>
  </div>
);

export default LoadingSkeleton;
