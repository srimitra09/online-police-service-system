import { CheckCircle2, Clock } from "lucide-react";

const ComplaintTimeline = ({ timeline = [] }) => {
  if (!timeline.length) return null;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
        Complaint Tracking Timeline
      </p>
      <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-white/10">
        {timeline.map((stage) => (
          <div key={stage.key} className="relative flex items-start justify-between gap-3">
            <span
              className={`absolute -left-6 mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border ${
                stage.completed
                  ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-300"
                  : "border-white/15 bg-[#0B1120] text-slate-500"
              }`}
            >
              {stage.completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
            </span>
            <div>
              <p className={`text-sm font-semibold ${stage.completed ? "text-white" : "text-slate-400"}`}>
                {stage.label}
              </p>
              <p className="text-xs text-slate-400">{stage.description}</p>
            </div>
            <span className="shrink-0 text-right font-mono text-[11px] text-slate-400">
              {stage.timestamp ? new Date(stage.timestamp).toLocaleString() : "Pending"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ComplaintTimeline;
