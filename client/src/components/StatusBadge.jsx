const badgeStyles = {
  Pending: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
  Acknowledged: "bg-blue-500/15 text-blue-300 ring-blue-400/30",
  "Officer Assigned": "bg-indigo-500/15 text-indigo-300 ring-indigo-400/30",
  Responding: "bg-orange-500/15 text-orange-300 ring-orange-400/30",
  "Under Investigation": "bg-sky-500/15 text-sky-300 ring-sky-400/30",
  Resolved: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  Cancelled: "bg-slate-500/20 text-slate-300 ring-slate-400/30",
  Approved: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  Rejected: "bg-rose-500/15 text-rose-300 ring-rose-400/30",
  open: "bg-slate-500/15 text-slate-300 ring-slate-400/30",
  claimed: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  closed: "bg-slate-500/15 text-slate-400 ring-slate-500/30",
  lost: "bg-rose-500/15 text-rose-300 ring-rose-400/30",
  found: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  citizen: "bg-blue-500/15 text-blue-300 ring-blue-400/30",
  police: "bg-indigo-500/15 text-indigo-300 ring-indigo-400/30",
  admin: "bg-amber-500/15 text-amber-200 ring-amber-400/30",
  Verified: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  Unverified: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
  Emergency: "bg-rose-600/90 text-white ring-rose-400/40"
};

const dotColors = {
  Pending: "bg-amber-400",
  Acknowledged: "bg-blue-400",
  "Officer Assigned": "bg-indigo-400",
  Responding: "bg-orange-400",
  "Under Investigation": "bg-sky-400",
  Resolved: "bg-emerald-400",
  Cancelled: "bg-slate-400",
  Approved: "bg-emerald-400",
  Rejected: "bg-rose-400",
  open: "bg-slate-400",
  claimed: "bg-emerald-400",
  closed: "bg-slate-500",
  lost: "bg-rose-400",
  found: "bg-emerald-400",
  citizen: "bg-blue-400",
  police: "bg-indigo-400",
  admin: "bg-amber-400",
  Verified: "bg-emerald-400",
  Unverified: "bg-amber-400",
  Emergency: "bg-white"
};

const StatusBadge = ({ value, className = "" }) => {
  const style = badgeStyles[value] || "bg-slate-500/15 text-slate-300 ring-slate-400/30";
  const dot = dotColors[value] || "bg-slate-400";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ring-inset ${style} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {value}
    </span>
  );
};

export default StatusBadge;
