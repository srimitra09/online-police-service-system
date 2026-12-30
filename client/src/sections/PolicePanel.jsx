import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Loader2,
  MessageSquare,
  Paperclip,
  Phone,
  Search,
  Siren,
  User
} from "lucide-react";
import api, { SERVER_ORIGIN, getErrorMessage } from "../lib/api";
import SectionCard from "../components/SectionCard";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import LoadingSkeleton from "../components/LoadingSkeleton";
import NotificationCenter from "../components/NotificationCenter";
import ProfileView from "../components/ProfileView";
import EmptyState from "../components/EmptyState";
import ComplaintTimeline from "../components/ComplaintTimeline";

const parseAttachments = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const darkTooltipStyle = {
  backgroundColor: "#0F1629",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: "12px",
  color: "#f8fafc"
};

const PolicePanel = ({ tab, onNavigate, onUnreadChange }) => {
  const [data, setData] = useState({ assignedCases: [], stats: {}, notifications: [], sosRequests: [] });
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [selectedCase, setSelectedCase] = useState(null);
  const [activeCaseId, setActiveCaseId] = useState("");
  const [loadingCase, setLoadingCase] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [sosBusyId, setSosBusyId] = useState("");

  const updateForm = useForm({ defaultValues: { status: "Under Investigation", note: "", message: "" } });

  const load = async () => {
    try {
      const [dashboard, notifications, sos] = await Promise.all([
        api.get("/police/dashboard"),
        api.get("/police/notifications"),
        api.get("/sos")
      ]);
      const notes = notifications.data.notifications || [];
      onUnreadChange?.(notes.filter((n) => !n.isRead).length);
      const cases = dashboard.data.assignedCases || [];
      setData({
        assignedCases: cases,
        stats: dashboard.data.stats || {},
        notifications: notes,
        sosRequests: sos.data.sosRequests || []
      });
      if (!activeCaseId && cases.length > 0) {
        setActiveCaseId(cases[0]._id);
      }
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load police operations data"));
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    load();
    const handleRealtime = () => load();
    window.addEventListener("opss:realtime", handleRealtime);
    return () => window.removeEventListener("opss:realtime", handleRealtime);
  }, []);

  const openCaseModal = async (item) => {
    setSelectedCase(item);
    updateForm.reset({ status: item.status || "Under Investigation", note: "", message: "" });
    try {
      setLoadingCase(true);
      const res = await api.get(`/police/cases/${item._id}`);
      if (res.data.caseRecord) {
        setSelectedCase(res.data.caseRecord);
        updateForm.reset({
          status: res.data.caseRecord.status || "Under Investigation",
          note: "",
          message: ""
        });
      }
    } catch (err) {
      setError(getErrorMessage(err, "Unable to fetch full case details"));
    } finally {
      setLoadingCase(false);
    }
  };

  const handleUpdateCase = async (targetId, values, isModal = true) => {
    if (!targetId) return;
    try {
      setError("");
      setSuccess("");
      setUpdating(true);
      const res = await api.patch(`/police/cases/${targetId}`, {
        status: values.status,
        note: values.note,
        message: values.message
      });
      if (isModal) {
        setSelectedCase(res.data.caseRecord);
      }
      updateForm.reset({ status: res.data.caseRecord.status, note: "", message: "" });
      await load();
      setSuccess(`Case ${res.data.caseRecord.caseIdentifier} updated successfully.`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update case"));
    } finally {
      setUpdating(false);
    }
  };

  const handleSosStatus = async (id, status) => {
    try {
      setError("");
      setSuccess("");
      setSosBusyId(id);
      const res = await api.patch(`/sos/${id}/status`, { status });
      await load();
      setSuccess(`SOS ${res.data.sosRequest.sosId} updated to ${status}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update SOS status"));
    } finally {
      setSosBusyId("");
    }
  };

  const chartData = useMemo(
    () => [
      { status: "Pending", count: data.stats.pending || 0 },
      { status: "Investigating", count: data.stats.investigating || 0 },
      { status: "Resolved", count: data.stats.resolved || 0 }
    ],
    [data.stats]
  );

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    const forceFir = tab === "fir";
    return data.assignedCases.filter((item) => {
      if (forceFir && item.caseType !== "fir") return false;
      if (!forceFir && typeFilter !== "all" && item.caseType !== typeFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      return (
        !q ||
        item.caseIdentifier?.toLowerCase().includes(q) ||
        item.caseLabel?.toLowerCase().includes(q) ||
        item.citizen?.fullName?.toLowerCase().includes(q)
      );
    });
  }, [data.assignedCases, tab, search, statusFilter, typeFilter]);

  const investigationCase = useMemo(
    () => data.assignedCases.find((c) => c._id === activeCaseId) || data.assignedCases[0] || null,
    [data.assignedCases, activeCaseId]
  );

  useEffect(() => {
    if (tab === "investigation" && investigationCase) {
      updateForm.reset({
        status: investigationCase.status || "Under Investigation",
        note: "",
        message: ""
      });
    }
  }, [tab, investigationCase?._id]);

  if (initialLoading) {
    return <LoadingSkeleton />;
  }

  const activeSosCount = data.sosRequests.filter((s) => !["Resolved", "Cancelled"].includes(s.status)).length;
  const modalLinked = selectedCase?.caseType === "fir" ? selectedCase?.fir : selectedCase?.complaint;
  const modalAttachments = parseAttachments(modalLinked?.attachments);
  const invLinked = investigationCase?.caseType === "fir" ? investigationCase?.fir : investigationCase?.complaint;
  const invAttachments = parseAttachments(invLinked?.attachments);

  return (
    <div className="space-y-6 animate-fade-slide">
      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-300">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-3 text-sm font-medium text-emerald-300">
          {success}
        </div>
      ) : null}

      {tab === "overview" && (
        <div className="space-y-6">
          {activeSosCount > 0 ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <Siren className="h-5 w-5 text-rose-400" />
                <div>
                  <p className="text-sm font-bold text-white">
                    {activeSosCount} Active Emergency SOS Alert{activeSosCount === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-rose-200/80">Review incoming or assigned SOS requests for immediate response.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("sos")}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Open SOS Queue
              </button>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Assigned Cases" value={data.stats.total || 0} subtitle="Total active caseload" icon={Briefcase} tone="blue" />
            <StatCard label="Active SOS Alerts" value={activeSosCount} subtitle="Incoming & assigned" icon={Siren} tone="rose" />
            <StatCard label="Investigating" value={data.stats.investigating || 0} subtitle="Active fieldwork" icon={Search} tone="amber" />
            <StatCard label="Resolved" value={data.stats.resolved || 0} subtitle="Completed cases" icon={CheckCircle2} tone="emerald" />
          </div>

          <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
            <SectionCard title="Caseload Breakdown" subtitle="Assigned cases by investigation stage">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="status" tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={darkTooltipStyle} />
                    <Bar dataKey="count" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Recent Assigned Cases"
              subtitle="Click any case to inspect citizen details and update status"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("cases")}
                  className="text-xs font-semibold text-blue-400 hover:underline"
                >
                  Open full queue
                </button>
              }
            >
              <DataTable
                rows={data.assignedCases.slice(0, 5)}
                emptyTitle="No assigned cases"
                emptyDescription="Cases assigned to your badge will appear here."
                onRowClick={openCaseModal}
                columns={[
                  {
                    key: "caseIdentifier",
                    label: "Case ID",
                    render: (row) => <span className="font-mono text-xs font-semibold text-blue-400">{row.caseIdentifier}</span>
                  },
                  {
                    key: "caseLabel",
                    label: "Subject",
                    render: (row) => (
                      <div>
                        <p className="font-semibold text-white">{row.caseLabel}</p>
                        <p className="text-xs text-slate-400">{row.citizen?.fullName || "Citizen"}</p>
                      </div>
                    )
                  },
                  { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> }
                ]}
              />
            </SectionCard>
          </div>
        </div>
      )}

      {tab === "sos" && (
        <SectionCard
          title="Emergency SOS Dispatch Queue"
          subtitle="Accept incoming SOS alerts, update response progress, and mark resolved"
        >
          <DataTable
            rows={data.sosRequests}
            emptyTitle="No active SOS alerts"
            emptyDescription="Incoming unassigned and assigned Emergency SOS requests will appear here."
            columns={[
              {
                key: "sosId",
                label: "SOS ID",
                render: (row) => <span className="font-mono text-xs font-bold text-rose-400">{row.sosId}</span>
              },
              {
                key: "citizen",
                label: "Citizen",
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.citizen?.fullName || "Citizen"}</p>
                    <p className="text-xs text-slate-400">{row.citizen?.phone || "—"}</p>
                  </div>
                )
              },
              {
                key: "description",
                label: "Emergency & Location",
                render: (row) => (
                  <div>
                    <p className="text-sm text-slate-200">{row.description}</p>
                    <p className="text-xs text-slate-400">
                      {row.locationLabel || "No manual location"}
                      {row.latitude !== null && row.longitude !== null
                        ? ` • GPS: ${row.latitude}, ${row.longitude}`
                        : ""}
                    </p>
                  </div>
                )
              },
              { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
              {
                key: "actions",
                label: "Officer Response",
                render: (row) => {
                  const busy = sosBusyId === row._id;
                  if (["Resolved", "Cancelled"].includes(row.status)) {
                    return <span className="text-xs text-slate-500">Completed</span>;
                  }
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {row.status === "Pending" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSosStatus(row._id, "Acknowledged")}
                          className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                        >
                          Accept / Acknowledge
                        </button>
                      ) : null}
                      {row.status !== "Responding" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSosStatus(row._id, "Responding")}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60"
                        >
                          Responding
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSosStatus(row._id, "Resolved")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        Resolve
                      </button>
                    </div>
                  );
                }
              }
            ]}
          />
        </SectionCard>
      )}

      {(tab === "cases" || tab === "fir") && (
        <SectionCard
          title={tab === "fir" ? "Assigned FIR Management" : "Assigned Cases"}
          subtitle={
            tab === "fir"
              ? "Review and update First Information Reports assigned to you"
              : "Manage investigations, record officer notes, and send citizen updates"
          }
        >
          <DataTable
            rows={filteredCases}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search by Case ID, subject, or citizen name..."
            emptyTitle={tab === "fir" ? "No assigned FIRs" : "No matching assigned cases"}
            emptyDescription="Cases assigned by an administrator will appear in this queue."
            filters={
              <div className="flex flex-wrap items-center gap-2">
                {tab === "cases" ? (
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="rounded-xl text-xs font-medium"
                  >
                    <option value="all">All Types</option>
                    <option value="complaint">Complaints</option>
                    <option value="fir">FIRs</option>
                  </select>
                ) : null}
                {["all", "Pending", "Under Investigation", "Resolved"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      statusFilter === status
                        ? "bg-blue-600 text-white"
                        : "border border-white/10 bg-[#0B1120] text-slate-400 hover:text-white"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            }
            columns={[
              {
                key: "caseIdentifier",
                label: "Identifier",
                render: (row) => (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-400">{row.caseIdentifier}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                      {row.caseType}
                    </span>
                  </div>
                )
              },
              {
                key: "caseLabel",
                label: "Case Title",
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.caseLabel}</p>
                    <p className="line-clamp-1 text-xs text-slate-400">{row.caseDescription}</p>
                  </div>
                )
              },
              {
                key: "citizen",
                label: "Citizen",
                render: (row) => (
                  <div>
                    <p className="font-medium text-white">{row.citizen?.fullName || "Citizen"}</p>
                    <p className="text-xs text-slate-400">{row.citizen?.phone || "—"}</p>
                  </div>
                )
              },
              { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
              {
                key: "actions",
                label: "Action",
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => openCaseModal(row)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Manage
                  </button>
                )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "investigation" && (
        <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
          <SectionCard title="Select Active Case" subtitle="Choose an assigned case to investigate">
            {data.assignedCases.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No cases assigned"
                description="Once an administrator assigns a case to you, it will appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {data.assignedCases.map((item) => {
                  const isActive = investigationCase?._id === item._id;
                  return (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() => setActiveCaseId(item._id)}
                      className={`w-full rounded-xl border p-4 text-left transition-all ${
                        isActive
                          ? "border-blue-500 bg-blue-500/15"
                          : "border-white/10 bg-[#0B1120] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-400">{item.caseIdentifier}</span>
                        <StatusBadge value={item.status} />
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-white">{item.caseLabel}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {item.citizen?.fullName || "Citizen"} • {item.citizen?.phone || "—"}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={investigationCase ? investigationCase.caseLabel : "Investigation Workspace"}
            subtitle={
              investigationCase
                ? `${investigationCase.caseType.toUpperCase()} • ${investigationCase.caseIdentifier}`
                : "Select a case to view details"
            }
          >
            {investigationCase ? (
              <div className="space-y-5">
                <div className="grid gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Status</p>
                    <div className="mt-1.5"><StatusBadge value={investigationCase.status} /></div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Citizen</p>
                    <p className="mt-1 text-sm font-semibold text-white">{investigationCase.citizen?.fullName || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Phone</p>
                    <p className="mt-1 text-sm text-slate-300">{investigationCase.citizen?.phone || "—"}</p>
                  </div>
                </div>

                {investigationCase.timeline?.length > 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4">
                    <ComplaintTimeline timeline={investigationCase.timeline} />
                  </div>
                ) : null}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Description</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{investigationCase.caseDescription}</p>
                </div>

                {invAttachments.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {invAttachments.map((url, idx) => (
                      <a
                        key={url}
                        href={`${SERVER_ORIGIN}${url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        Attachment #{idx + 1}
                      </a>
                    ))}
                  </div>
                ) : null}

                <form
                  onSubmit={updateForm.handleSubmit((values) => handleUpdateCase(investigationCase._id, values, false))}
                  className="space-y-4 border-t border-white/10 pt-4"
                >
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Update Case Status
                    </label>
                    <select className="w-full rounded-xl text-sm" {...updateForm.register("status")}>
                      <option value="Pending">Pending</option>
                      <option value="Under Investigation">Under Investigation</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <textarea rows="3" className="w-full rounded-xl text-sm" placeholder="Investigation note..." {...updateForm.register("note")} />
                    <textarea rows="3" className="w-full rounded-xl text-sm" placeholder="Citizen communication..." {...updateForm.register("message")} />
                  </div>
                  <button
                    type="submit"
                    disabled={updating}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                  >
                    {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {updating ? "Updating..." : "Update Investigation"}
                  </button>
                </form>
              </div>
            ) : (
              <EmptyState icon={FileCheck2} title="No case selected" description="Select an assigned case from the left panel." />
            )}
          </SectionCard>
        </div>
      )}

      {tab === "notifications" && (
        <NotificationCenter
          notifications={data.notifications}
          onMarkRead={async (id) => {
            await api.patch(`/notifications/${id}/read`);
            await load();
          }}
        />
      )}

      {tab === "profile" && <ProfileView />}

      {/* Case Investigation Modal */}
      <Modal
        open={Boolean(selectedCase)}
        onClose={() => setSelectedCase(null)}
        title={selectedCase?.caseLabel || "Case Details"}
        subtitle={`${selectedCase?.caseType === "fir" ? "FIR" : "Complaint"} • ${selectedCase?.caseIdentifier || ""}`}
        maxWidth="max-w-3xl"
      >
        {selectedCase ? (
          <div className="space-y-6">
            {loadingCase ? (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Refreshing latest case record...
              </div>
            ) : null}

            <div className="grid gap-4 rounded-xl border border-white/10 bg-[#0B1120] p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Status</p>
                <div className="mt-1.5"><StatusBadge value={selectedCase.status} /></div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Citizen</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <User className="h-3.5 w-3.5 text-blue-400" />
                  {selectedCase.citizen?.fullName || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Contact</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-300">
                  <Phone className="h-3.5 w-3.5 text-blue-400" />
                  {selectedCase.citizen?.phone || "—"}
                </p>
              </div>
            </div>

            {selectedCase.timeline?.length > 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4">
                <ComplaintTimeline timeline={selectedCase.timeline} />
              </div>
            ) : null}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Incident Details</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{selectedCase.caseDescription}</p>
              {modalLinked?.location || modalLinked?.incidentLocation ? (
                <p className="mt-2 text-xs font-medium text-slate-400">
                  Location: <span className="text-white">{modalLinked.incidentLocation || modalLinked.location}</span>
                </p>
              ) : null}
            </div>

            {modalAttachments.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Evidence Attachments</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {modalAttachments.map((url, idx) => (
                    <a
                      key={url}
                      href={`${SERVER_ORIGIN}${url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Attachment #{idx + 1}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#0B1120]/60 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <FileCheck2 className="h-3.5 w-3.5 text-blue-400" />
                  Investigation Notes ({selectedCase.notes?.length || 0})
                </p>
                <div className="mt-3 max-h-40 space-y-2 overflow-y-auto">
                  {selectedCase.notes?.length > 0 ? (
                    selectedCase.notes.map((n, idx) => (
                      <div key={idx} className="rounded-lg border border-white/5 bg-[#0F1629] p-2.5 text-xs text-slate-300">
                        <p>{n.message}</p>
                        <p className="mt-1 text-[10px] text-slate-500">
                          {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">No internal notes recorded yet.</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1120]/60 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5 text-blue-400" />
                  Citizen Messages ({selectedCase.citizenMessages?.length || 0})
                </p>
                <div className="mt-3 max-h-40 space-y-2 overflow-y-auto">
                  {selectedCase.citizenMessages?.length > 0 ? (
                    selectedCase.citizenMessages.map((m, idx) => (
                      <div key={idx} className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-2.5 text-xs text-slate-200">
                        <p>{m.message}</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {m.createdAt ? new Date(m.createdAt).toLocaleString() : ""}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">No messages sent to citizen yet.</p>
                  )}
                </div>
              </div>
            </div>

            <form
              onSubmit={updateForm.handleSubmit((values) => handleUpdateCase(selectedCase._id, values, true))}
              className="space-y-4 border-t border-white/10 pt-4"
            >
              <h4 className="text-sm font-semibold text-white">Update Investigation Progress</h4>
              <select className="w-full rounded-xl text-sm sm:w-64" {...updateForm.register("status")}>
                <option value="Pending">Pending</option>
                <option value="Under Investigation">Under Investigation</option>
                <option value="Resolved">Resolved</option>
              </select>
              <div className="grid gap-4 sm:grid-cols-2">
                <textarea rows="3" className="w-full rounded-xl text-sm" placeholder="Add officer findings..." {...updateForm.register("note")} />
                <textarea rows="3" className="w-full rounded-xl text-sm" placeholder="Update visible to citizen..." {...updateForm.register("message")} />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedCase(null)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {updating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {updating ? "Saving..." : "Save Update"}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default PolicePanel;
