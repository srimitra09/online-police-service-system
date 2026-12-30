import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  ShieldAlert,
  Siren,
  Trash2,
  Users,
  XCircle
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
import ComplaintTimeline from "../components/ComplaintTimeline";

const darkTooltipStyle = {
  backgroundColor: "#0F1629",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: "12px",
  color: "#f8fafc"
};

const SOS_STATUS_OPTIONS = [
  "Pending",
  "Acknowledged",
  "Officer Assigned",
  "Responding",
  "Resolved",
  "Cancelled"
];

const AdminPanel = ({ tab, onNavigate, onUnreadChange }) => {
  const [data, setData] = useState({
    totals: {},
    charts: { complaintsByStatus: [], usersByRole: [] },
    users: [],
    cases: [],
    reports: { complaints: [], firs: [], certificates: [] },
    sosRequests: [],
    auditLogs: [],
    notifications: []
  });
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyKey, setBusyKey] = useState("");

  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [policeSearch, setPoliceSearch] = useState("");
  const [caseSearch, setCaseSearch] = useState("");
  const [caseStatusFilter, setCaseStatusFilter] = useState("all");
  const [sosSearch, setSosSearch] = useState("");
  const [sosStatusFilter, setSosStatusFilter] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");
  const [reportTab, setReportTab] = useState("complaints");

  const [createUserModal, setCreateUserModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [selectedCase, setSelectedCase] = useState(null);

  const userForm = useForm({ defaultValues: { role: "citizen" } });
  const settingsForm = useForm({ defaultValues: { sessionTimeout: "15m", smsProvider: "twilio", notes: "" } });

  const load = async () => {
    try {
      const [summary, users, cases, reports, sos, audit, notifications] = await Promise.all([
        api.get("/admin/dashboard"),
        api.get("/admin/users"),
        api.get("/admin/cases"),
        api.get("/admin/reports"),
        api.get("/sos"),
        api.get("/admin/audit-logs"),
        api.get("/notifications")
      ]);
      const notes = notifications.data.notifications || [];
      onUnreadChange?.(notes.filter((n) => !n.isRead).length);
      setData({
        ...summary.data,
        users: users.data.users || [],
        cases: cases.data.cases || [],
        reports: reports.data.reports || { complaints: [], firs: [], certificates: [] },
        sosRequests: sos.data.sosRequests || [],
        auditLogs: audit.data.auditLogs || [],
        notifications: notes
      });
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load administrator data"));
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

  const officers = useMemo(() => data.users.filter((u) => u.role === "police"), [data.users]);

  const officerCaseCount = useMemo(() => {
    const counts = {};
    for (const c of data.cases) {
      const id = c.assignedOfficer?._id;
      if (id) counts[id] = (counts[id] || 0) + 1;
    }
    return counts;
  }, [data.cases]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return data.users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      return (
        !q ||
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.phone?.toLowerCase().includes(q)
      );
    });
  }, [data.users, userSearch, roleFilter]);

  const filteredOfficers = useMemo(() => {
    const q = policeSearch.trim().toLowerCase();
    return officers.filter(
      (u) =>
        !q ||
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.badgeNumber?.toLowerCase().includes(q) ||
        u.stationName?.toLowerCase().includes(q)
    );
  }, [officers, policeSearch]);

  const filteredCases = useMemo(() => {
    const q = caseSearch.trim().toLowerCase();
    return data.cases.filter((c) => {
      if (caseStatusFilter !== "all" && c.status !== caseStatusFilter) return false;
      return (
        !q ||
        c.caseIdentifier?.toLowerCase().includes(q) ||
        c.caseLabel?.toLowerCase().includes(q) ||
        c.citizen?.fullName?.toLowerCase().includes(q) ||
        c.assignedOfficer?.fullName?.toLowerCase().includes(q)
      );
    });
  }, [data.cases, caseSearch, caseStatusFilter]);

  const filteredSos = useMemo(() => {
    const q = sosSearch.trim().toLowerCase();
    return data.sosRequests.filter((s) => {
      if (sosStatusFilter !== "all" && s.status !== sosStatusFilter) return false;
      return (
        !q ||
        s.sosId?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q) ||
        s.citizen?.fullName?.toLowerCase().includes(q) ||
        s.officer?.fullName?.toLowerCase().includes(q)
      );
    });
  }, [data.sosRequests, sosSearch, sosStatusFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return data.auditLogs.filter((log) => {
      if (auditActionFilter !== "all" && log.action !== auditActionFilter) return false;
      return (
        !q ||
        log.actorName?.toLowerCase().includes(q) ||
        log.action?.toLowerCase().includes(q) ||
        log.targetId?.toLowerCase().includes(q) ||
        log.summary?.toLowerCase().includes(q)
      );
    });
  }, [data.auditLogs, auditSearch, auditActionFilter]);

  const handleCreateUser = async (values) => {
    try {
      setError("");
      setSuccess("");
      setBusyKey("create-user");
      await api.post("/admin/users", values);
      setCreateUserModal(false);
      userForm.reset({ role: "citizen" });
      await load();
      setSuccess(`User account created for ${values.email}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to create user"));
    } finally {
      setBusyKey("");
    }
  };

  const handleToggleVerify = async (item) => {
    try {
      setError("");
      setSuccess("");
      setBusyKey(`verify-${item._id}`);
      await api.put(`/admin/users/${item._id}`, { isVerified: !item.isVerified });
      await load();
      setSuccess(`${item.fullName} is now ${!item.isVerified ? "verified" : "unverified"}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update verification status"));
    } finally {
      setBusyKey("");
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      setError("");
      setSuccess("");
      setBusyKey("delete-user");
      await api.delete(`/admin/users/${deleteTarget._id}`);
      setDeleteTarget(null);
      await load();
      setSuccess("User deleted.");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete user"));
    } finally {
      setBusyKey("");
    }
  };

  const handleAssignOfficer = async (caseId, officerId) => {
    if (!officerId) return;
    try {
      setError("");
      setSuccess("");
      setBusyKey(`assign-${caseId}`);
      await api.patch(`/admin/cases/${caseId}/assign`, { officerId });
      await load();
      setSuccess("Officer assigned and case moved to Under Investigation.");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to assign officer"));
    } finally {
      setBusyKey("");
    }
  };

  const handleAssignSosOfficer = async (sosId, officerId) => {
    if (!officerId) return;
    try {
      setError("");
      setSuccess("");
      setBusyKey(`sos-assign-${sosId}`);
      await api.patch(`/sos/${sosId}/assign`, { officerId });
      await load();
      setSuccess("Officer assigned to SOS request.");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to assign officer to SOS"));
    } finally {
      setBusyKey("");
    }
  };

  const handleUpdateSosStatus = async (sosId, status) => {
    if (!status) return;
    try {
      setError("");
      setSuccess("");
      setBusyKey(`sos-status-${sosId}`);
      await api.patch(`/sos/${sosId}/status`, { status });
      await load();
      setSuccess(`SOS status updated to ${status}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update SOS status"));
    } finally {
      setBusyKey("");
    }
  };

  const handleApproveCertificate = async (certId) => {
    try {
      setError("");
      setSuccess("");
      setBusyKey(`approve-${certId}`);
      await api.patch(`/certificate/${certId}/approve`);
      await load();
      setSuccess("Certificate approved and PDF generated.");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to approve certificate"));
    } finally {
      setBusyKey("");
    }
  };

  const handleRejectCertificate = async (certId) => {
    try {
      setError("");
      setSuccess("");
      setBusyKey(`reject-${certId}`);
      await api.patch(`/certificate/${certId}/reject`);
      await load();
      setSuccess("Certificate application rejected.");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to reject certificate"));
    } finally {
      setBusyKey("");
    }
  };

  if (initialLoading) {
    return <LoadingSkeleton />;
  }

  const activeSosCount = data.sosRequests.filter((s) => !["Resolved", "Cancelled"].includes(s.status)).length;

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
                    {activeSosCount} Active Emergency SOS Request{activeSosCount === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-rose-200/80">Assign an officer or monitor live dispatch status.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("sos")}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Monitor SOS Requests
              </button>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Users" value={data.totals.users || 0} icon={Users} tone="blue" />
            <StatCard label="Complaints" value={data.totals.complaints || 0} icon={FileText} tone="blue" />
            <StatCard label="FIRs" value={data.totals.firs || 0} icon={ShieldAlert} tone="amber" />
            <StatCard label="SOS Alerts" value={data.totals.sosRequests || 0} icon={Siren} tone="rose" />
            <StatCard label="Certificates" value={data.totals.certificates || 0} icon={Award} tone="emerald" />
            <StatCard label="Cases" value={data.totals.cases || 0} icon={ClipboardList} tone="amber" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard title="Complaints by Status" subtitle="Real-time complaint resolution distribution">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.complaintsByStatus || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="_id" tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={darkTooltipStyle} />
                    <Bar dataKey="total" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Registered Accounts by Role" subtitle="Citizens, police officers, and administrators">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.usersByRole || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="_id" tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={darkTooltipStyle} />
                    <Bar dataKey="total" fill="#10b981" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="Recent Case Queue"
            subtitle="Monitor unassigned complaints & FIRs requiring officer dispatch"
            action={
              <button
                type="button"
                onClick={() => onNavigate("cases")}
                className="text-xs font-semibold text-blue-400 hover:underline"
              >
                Manage all cases
              </button>
            }
          >
            <DataTable
              rows={data.cases.slice(0, 5)}
              columns={[
                {
                  key: "caseIdentifier",
                  label: "Case ID",
                  render: (row) => <span className="font-mono text-xs font-semibold text-blue-400">{row.caseIdentifier}</span>
                },
                { key: "caseLabel", label: "Subject", render: (row) => <span className="font-semibold text-white">{row.caseLabel}</span> },
                {
                  key: "assignedOfficer",
                  label: "Assigned Officer",
                  render: (row) =>
                    row.assignedOfficer?.fullName ? (
                      <span className="text-sm font-medium text-slate-200">{row.assignedOfficer.fullName}</span>
                    ) : (
                      <span className="text-xs font-medium text-amber-400">Unassigned</span>
                    )
                },
                { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> }
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === "sos" && (
        <SectionCard
          title="Emergency SOS Monitor"
          subtitle="Track all citizen SOS alerts, assign officers, and update dispatch status"
        >
          <DataTable
            rows={filteredSos}
            searchValue={sosSearch}
            onSearchChange={setSosSearch}
            searchPlaceholder="Search by SOS ID, citizen, officer, or description..."
            emptyTitle="No SOS requests found"
            emptyDescription="Citizen Emergency SOS alerts will appear here in real time."
            filters={
              <select
                value={sosStatusFilter}
                onChange={(e) => setSosStatusFilter(e.target.value)}
                className="rounded-xl text-xs font-medium"
              >
                <option value="all">All Statuses</option>
                {SOS_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            }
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
                label: "Details & GPS",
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
              {
                key: "assign",
                label: "Assign Officer",
                render: (row) => (
                  <select
                    className="rounded-xl text-xs font-medium"
                    value={row.assignedOfficerId || ""}
                    disabled={busyKey === `sos-assign-${row._id}` || ["Resolved", "Cancelled"].includes(row.status)}
                    onChange={(e) => handleAssignSosOfficer(row._id, e.target.value)}
                  >
                    <option value="">Unassigned — Select officer</option>
                    {officers.map((officer) => (
                      <option key={officer._id} value={officer._id}>
                        {officer.fullName}
                        {officer.badgeNumber ? ` (${officer.badgeNumber})` : ""}
                      </option>
                    ))}
                  </select>
                )
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <select
                    className="rounded-xl text-xs font-medium"
                    value={row.status}
                    disabled={busyKey === `sos-status-${row._id}`}
                    onChange={(e) => handleUpdateSosStatus(row._id, e.target.value)}
                  >
                    {SOS_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "users" && (
        <SectionCard
          title="User Directory"
          subtitle={`${data.users.length} total accounts across Citizen, Police, and Admin roles`}
          action={
            <button
              type="button"
              onClick={() => {
                userForm.reset({ role: "citizen" });
                setCreateUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              Create User
            </button>
          }
        >
          <DataTable
            rows={filteredUsers}
            searchValue={userSearch}
            onSearchChange={setUserSearch}
            searchPlaceholder="Search by name, email, or phone..."
            filters={
              <div className="flex flex-wrap gap-1.5">
                {["all", "citizen", "police", "admin"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      roleFilter === r
                        ? "bg-blue-600 text-white"
                        : "border border-white/10 bg-[#0B1120] text-slate-400 hover:text-white"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            }
            columns={[
              {
                key: "fullName",
                label: "User",
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.fullName}</p>
                    <p className="text-xs text-slate-400">{row.email}</p>
                  </div>
                )
              },
              { key: "phone", label: "Phone" },
              { key: "role", label: "Role", render: (row) => <StatusBadge value={row.role} /> },
              {
                key: "isVerified",
                label: "Verification",
                render: (row) => <StatusBadge value={row.isVerified ? "Verified" : "Unverified"} />
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === `verify-${row._id}`}
                      onClick={() => handleToggleVerify(row)}
                      className="rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      {row.isVerified ? "Unverify" : "Verify"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "police" && (
        <SectionCard
          title="Police Force Management"
          subtitle={`${officers.length} registered officer${officers.length === 1 ? "" : "s"}`}
          action={
            <button
              type="button"
              onClick={() => {
                userForm.reset({ role: "police" });
                setCreateUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              Add Officer
            </button>
          }
        >
          <DataTable
            rows={filteredOfficers}
            searchValue={policeSearch}
            onSearchChange={setPoliceSearch}
            searchPlaceholder="Search officers by name, badge, or station..."
            emptyTitle="No police officers found"
            emptyDescription="Add a police officer account to begin assigning cases."
            columns={[
              {
                key: "fullName",
                label: "Officer",
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.fullName}</p>
                    <p className="text-xs text-slate-400">{row.email}</p>
                  </div>
                )
              },
              { key: "badgeNumber", label: "Badge", render: (row) => row.badgeNumber || "—" },
              { key: "stationName", label: "Station", render: (row) => row.stationName || "—" },
              {
                key: "caseload",
                label: "Assigned Cases",
                render: (row) => (
                  <span className="inline-flex rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold text-blue-300">
                    {officerCaseCount[row._id] || 0}
                  </span>
                )
              },
              {
                key: "isVerified",
                label: "Status",
                render: (row) => <StatusBadge value={row.isVerified ? "Verified" : "Unverified"} />
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleVerify(row)}
                      className="rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      {row.isVerified ? "Suspend" : "Verify"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                    >
                      Remove
                    </button>
                  </div>
                )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "cases" && (
        <SectionCard title="Complaint & Case Assignment" subtitle="Assign investigating officers to open complaints and FIRs">
          <DataTable
            rows={filteredCases}
            searchValue={caseSearch}
            onSearchChange={setCaseSearch}
            searchPlaceholder="Search by case ID, subject, citizen, or officer..."
            filters={
              <div className="flex flex-wrap gap-1.5">
                {["all", "Pending", "Under Investigation", "Resolved"].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCaseStatusFilter(s)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      caseStatusFilter === s
                        ? "bg-blue-600 text-white"
                        : "border border-white/10 bg-[#0B1120] text-slate-400 hover:text-white"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            }
            columns={[
              {
                key: "caseIdentifier",
                label: "Case ID",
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
                label: "Subject",
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.caseLabel}</p>
                    <p className="text-xs text-slate-400">Citizen: {row.citizen?.fullName || "—"}</p>
                  </div>
                )
              },
              { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
              {
                key: "assign",
                label: "Assign Officer",
                render: (row) => (
                  <select
                    className="rounded-xl text-xs font-medium"
                    value={row.assignedOfficer?._id || ""}
                    disabled={busyKey === `assign-${row._id}`}
                    onChange={(e) => handleAssignOfficer(row._id, e.target.value)}
                  >
                    <option value="">Unassigned — Select officer</option>
                    {officers.map((officer) => (
                      <option key={officer._id} value={officer._id}>
                        {officer.fullName}
                        {officer.badgeNumber ? ` (${officer.badgeNumber})` : ""}
                      </option>
                    ))}
                  </select>
                )
              },
              {
                key: "inspect",
                label: "View",
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => setSelectedCase(row)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Details
                  </button>
                )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "reports" && (
        <SectionCard
          title="Operational Reports"
          subtitle="Recent complaints and FIR filings across the system"
          action={
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0B1120] p-1">
              {[
                { id: "complaints", label: `Complaints (${data.reports.complaints?.length || 0})` },
                { id: "firs", label: `FIRs (${data.reports.firs?.length || 0})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    reportTab === t.id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        >
          {reportTab === "complaints" && (
            <DataTable
              rows={data.reports.complaints || []}
              columns={[
                { key: "trackingId", label: "Tracking ID", render: (r) => <span className="font-mono text-xs font-semibold text-blue-400">{r.trackingId}</span> },
                { key: "title", label: "Title", render: (r) => <span className="font-semibold text-white">{r.title}</span> },
                { key: "category", label: "Category" },
                { key: "location", label: "Location" },
                { key: "status", label: "Status", render: (r) => <StatusBadge value={r.status} /> }
              ]}
            />
          )}

          {reportTab === "firs" && (
            <DataTable
              rows={data.reports.firs || []}
              columns={[
                { key: "firId", label: "FIR ID", render: (r) => <span className="font-mono text-xs font-semibold text-blue-400">{r.firId}</span> },
                { key: "subject", label: "Subject", render: (r) => <span className="font-semibold text-white">{r.subject}</span> },
                { key: "incidentLocation", label: "Location" },
                {
                  key: "incidentDate",
                  label: "Incident Date",
                  render: (r) => (r.incidentDate ? new Date(r.incidentDate).toLocaleDateString() : "—")
                },
                { key: "status", label: "Status", render: (r) => <StatusBadge value={r.status} /> }
              ]}
            />
          )}
        </SectionCard>
      )}

      {tab === "certificates" && (
        <SectionCard
          title="Police Clearance Certificate Issuance"
          subtitle="Approve or reject citizen applications and issue downloadable PDF certificates"
        >
          <DataTable
            rows={data.reports.certificates || []}
            emptyTitle="No certificate applications"
            emptyDescription="Submitted Police Clearance Certificate requests will appear here."
            columns={[
              { key: "applicationId", label: "Application ID", render: (r) => <span className="font-mono text-xs font-semibold text-blue-400">{r.applicationId}</span> },
              { key: "purpose", label: "Purpose", render: (r) => <span className="font-semibold text-white">{r.purpose}</span> },
              { key: "address", label: "Address" },
              { key: "status", label: "Status", render: (r) => <StatusBadge value={r.status} /> },
              {
                key: "actions",
                label: "Action",
                render: (r) =>
                  r.status === "Pending" ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyKey === `approve-${r._id}`}
                        onClick={() => handleApproveCertificate(r._id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {busyKey === `approve-${r._id}` ? "Approving..." : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `reject-${r._id}`}
                        onClick={() => handleRejectCertificate(r._id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  ) : r.pdfUrl ? (
                    <a
                      href={`${SERVER_ORIGIN}${r.pdfUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-300 ring-1 ring-blue-400/30 hover:bg-blue-500/25"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PDF
                    </a>
                  ) : (
                    <span className="text-xs text-slate-500">{r.status}</span>
                  )
              }
            ]}
          />
        </SectionCard>
      )}

      {tab === "audit-logs" && (
        <SectionCard
          title="Administrative Audit Logs"
          subtitle="Immutable security & operational audit trail (read-only)"
        >
          <DataTable
            rows={filteredAuditLogs}
            searchValue={auditSearch}
            onSearchChange={setAuditSearch}
            searchPlaceholder="Search by actor, action, target ID, or summary..."
            emptyTitle="No audit logs recorded"
            emptyDescription="Administrative and security actions will appear here automatically."
            filters={
              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="rounded-xl text-xs font-medium"
              >
                <option value="all">All Actions</option>
                {[
                  "USER_CREATED",
                  "USER_VERIFICATION_CHANGED",
                  "USER_DELETED",
                  "COMPLAINT_SUBMITTED",
                  "FIR_REGISTERED",
                  "CASE_ASSIGNED",
                  "CASE_STATUS_UPDATED",
                  "SOS_CREATED",
                  "SOS_ASSIGNED",
                  "SOS_STATUS_UPDATED",
                  "SOS_CANCELLED",
                  "CERTIFICATE_APPROVED",
                  "CERTIFICATE_REJECTED"
                ].map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            }
            columns={[
              {
                key: "createdAt",
                label: "Timestamp",
                render: (r) => (
                  <span className="font-mono text-xs text-slate-400">
                    {r.createdAt ? new Date(r.createdAt).toLocaleString() : "—"}
                  </span>
                )
              },
              {
                key: "actor",
                label: "Acting User",
                render: (r) => (
                  <div>
                    <p className="font-semibold text-white">{r.actorName}</p>
                    <p className="text-xs capitalize text-slate-400">{r.actorRole}</p>
                  </div>
                )
              },
              {
                key: "action",
                label: "Action",
                render: (r) => (
                  <span className="rounded-lg bg-blue-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-blue-300 ring-1 ring-blue-400/20">
                    {r.action}
                  </span>
                )
              },
              {
                key: "target",
                label: "Affected Record",
                render: (r) => (
                  <div>
                    <p className="font-mono text-xs font-semibold text-white">{r.targetId}</p>
                    <p className="text-[11px] text-slate-400">{r.targetType}</p>
                  </div>
                )
              },
              {
                key: "summary",
                label: "Summary",
                render: (r) => <span className="text-sm text-slate-300">{r.summary}</span>
              }
            ]}
          />
        </SectionCard>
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

      {tab === "settings" && (
        <SectionCard title="System Configuration" subtitle="Platform operational defaults and integration controls">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={settingsForm.handleSubmit(async (values) => {
              try {
                setError("");
                setSuccess("");
                setBusyKey("settings");
                const res = await api.patch("/admin/settings", values);
                await load();
                setSuccess(
                  `Settings applied (Session Timeout: ${res.data.settings.sessionTimeout}, SMS Provider: ${res.data.settings.smsProvider}).`
                );
              } catch (err) {
                setError(getErrorMessage(err, "Unable to update settings"));
              } finally {
                setBusyKey("");
              }
            })}
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Session Timeout
              </label>
              <input className="w-full rounded-xl text-sm" placeholder="15m" {...settingsForm.register("sessionTimeout")} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                SMS Provider
              </label>
              <input className="w-full rounded-xl text-sm" placeholder="twilio" {...settingsForm.register("smsProvider")} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Operational Notes
              </label>
              <textarea
                className="w-full rounded-xl text-sm"
                rows="4"
                placeholder="Administrative configuration remarks..."
                {...settingsForm.register("notes")}
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busyKey === "settings"}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {busyKey === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Settings
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {tab === "profile" && <ProfileView />}

      {/* Create User / Police Officer Modal */}
      <Modal
        open={createUserModal}
        onClose={() => setCreateUserModal(false)}
        title="Provision New Account"
        subtitle="Create a verified Citizen, Police Officer, or Administrator account"
      >
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={userForm.handleSubmit(handleCreateUser)}>
          <input className="rounded-xl text-sm sm:col-span-2" placeholder="Full name" {...userForm.register("fullName", { required: true })} />
          <input className="rounded-xl text-sm" type="email" placeholder="Email address" {...userForm.register("email", { required: true })} />
          <input className="rounded-xl text-sm" placeholder="Phone number" {...userForm.register("phone", { required: true })} />
          <input className="rounded-xl text-sm" type="password" placeholder="Password (min 8 chars)" {...userForm.register("password", { required: true, minLength: 8 })} />
          <select className="rounded-xl text-sm" {...userForm.register("role")}>
            <option value="citizen">Citizen</option>
            <option value="police">Police Officer</option>
            <option value="admin">Administrator</option>
          </select>
          <input className="rounded-xl text-sm" placeholder="Station name (optional)" {...userForm.register("stationName")} />
          <input className="rounded-xl text-sm" placeholder="Badge number (optional)" {...userForm.register("badgeNumber")} />
          <div className="flex justify-end gap-3 pt-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setCreateUserModal(false)}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyKey === "create-user"}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {busyKey === "create-user" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Account Deletion"
        subtitle="This action permanently removes the user and their linked records"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Are you sure you want to delete <span className="font-semibold text-white">{deleteTarget?.fullName}</span> (
            {deleteTarget?.email})?
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyKey === "delete-user"}
              onClick={handleDeleteUser}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {busyKey === "delete-user" ? "Deleting..." : "Delete User"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Case Inspection Modal */}
      <Modal
        open={Boolean(selectedCase)}
        onClose={() => setSelectedCase(null)}
        title={selectedCase?.caseLabel || "Case Details"}
        subtitle={`${selectedCase?.caseType === "fir" ? "FIR" : "Complaint"} • ${selectedCase?.caseIdentifier || ""}`}
        maxWidth="max-w-3xl"
      >
        {selectedCase ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={selectedCase.status} />
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                Citizen: {selectedCase.citizen?.fullName || "—"}
              </span>
              <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-300">
                Officer: {selectedCase.assignedOfficer?.fullName || "Unassigned"}
              </span>
            </div>
            {selectedCase.timeline?.length > 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4">
                <ComplaintTimeline timeline={selectedCase.timeline} />
              </div>
            ) : null}
            <p className="text-sm leading-relaxed text-slate-300">{selectedCase.caseDescription}</p>
            {selectedCase.notes?.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Officer Notes</p>
                {selectedCase.notes.map((n, i) => (
                  <div key={i} className="rounded-xl border border-white/10 bg-[#0B1120] p-3 text-xs text-slate-300">
                    {n.message}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default AdminPanel;
