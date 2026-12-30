import { useState } from "react";
import { AlertTriangle, Bell, Check, Info } from "lucide-react";
import SectionCard from "./SectionCard";
import EmptyState from "./EmptyState";
import StatusBadge from "./StatusBadge";

const NotificationCenter = ({ notifications = [], onMarkRead, canMarkRead = true }) => {
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const filtered = filter === "unread" ? notifications.filter((n) => !n.isRead) : notifications;

  const handleMarkRead = async (id) => {
    if (!onMarkRead) return;
    try {
      setBusyId(id);
      await onMarkRead(id);
    } finally {
      setBusyId("");
    }
  };

  return (
    <SectionCard
      title="Notification Center"
      subtitle={`${unreadCount} unread alert${unreadCount === 1 ? "" : "s"} across your portal`}
      action={
        <div className="inline-flex rounded-xl border border-white/10 bg-[#0B1120] p-1">
          {["all", "unread"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                filter === tab ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {tab === "unread" ? `Unread (${unreadCount})` : `All (${notifications.length})`}
            </button>
          ))}
        </div>
      }
    >
      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
          description="Official case updates, certificate statuses, and system alerts will appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((note) => {
            const isWarning = note.type === "warning";
            return (
              <div
                key={note._id}
                className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  note.isRead
                    ? "border-white/10 bg-[#0B1120]/50"
                    : "border-blue-500/40 bg-blue-500/10"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isWarning ? "bg-rose-500/20 text-rose-400" : "bg-blue-500/20 text-blue-400"
                    }`}
                  >
                    {isWarning ? <AlertTriangle className="h-4 w-4" /> : <Info className="h-4 w-4" />}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{note.title}</h3>
                      {!note.isRead ? <span className="inline-block h-2 w-2 rounded-full bg-blue-400" /> : null}
                    </div>
                    <p className="mt-1 text-sm text-slate-300">{note.message}</p>
                    {note.createdAt ? (
                      <p className="mt-1.5 text-xs text-slate-500">{new Date(note.createdAt).toLocaleString()}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  {!note.isRead && canMarkRead && onMarkRead ? (
                    <button
                      type="button"
                      disabled={busyId === note._id}
                      onClick={() => handleMarkRead(note._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {busyId === note._id ? "Updating..." : "Mark as read"}
                    </button>
                  ) : (
                    <StatusBadge value={note.isRead ? "closed" : "Pending"} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};

export default NotificationCenter;
