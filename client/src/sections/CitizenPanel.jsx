import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import {
  AlertOctagon,
  Award,
  CheckCircle2,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  MapPin,
  PackageSearch,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  Siren,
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
import EmptyState from "../components/EmptyState";
import ComplaintTimeline from "../components/ComplaintTimeline";

const complaintCategories = [
  "Theft",
  "Cyber Crime",
  "Traffic Violation",
  "Harassment",
  "Property Dispute",
  "Missing Person",
  "Fraud",
  "Other"
];

const CitizenPanel = ({ tab, onNavigate, onUnreadChange }) => {
  const [data, setData] = useState({
    complaints: [],
    firs: [],
    certificates: [],
    items: [],
    notifications: [],
    sosRequests: []
  });
  const [initialLoading, setInitialLoading] = useState(true);
  const [submitting, setSubmitting] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [complaintSearch, setComplaintSearch] = useState("");
  const [complaintStatusFilter, setComplaintStatusFilter] = useState("all");
  const [firSearch, setFirSearch] = useState("");
  const [trackingQuery, setTrackingQuery] = useState("");
  const [firTrackingQuery, setFirTrackingQuery] = useState("");

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [selectedType, setSelectedType] = useState("");
  const [fileComplaintModal, setFileComplaintModal] = useState(false);
  const [acknowledgedComplaint, setAcknowledgedComplaint] = useState(null);

  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [gpsState, setGpsState] = useState({
    status: "idle",
    latitude: null,
    longitude: null,
    message: ""
  });

  const [lostSearchQuery, setLostSearchQuery] = useState("");
  const [lostSearchType, setLostSearchType] = useState("found");
  const [searchResults, setSearchResults] = useState(null);

  const complaintForm = useForm({ defaultValues: { category: "Theft", emergency: false } });
  const firForm = useForm();
  const certificateForm = useForm();
  const lostForm = useForm({ defaultValues: { itemType: "lost" } });
  const sosForm = useForm();

  const load = async () => {
    try {
      const [complaints, firs, certificates, items, notifications, sos] = await Promise.all([
        api.get("/complaints/mine"),
        api.get("/fir/mine"),
        api.get("/certificate/mine"),
        api.get("/lost-found/mine"),
        api.get("/notifications"),
        api.get("/sos/mine")
      ]);
      const notes = notifications.data.notifications || [];
      onUnreadChange?.(notes.filter((n) => !n.isRead).length);
      setData({
        complaints: complaints.data.complaints || [],
        firs: firs.data.firs || [],
        certificates: certificates.data.certificates || [],
        items: items.data.items || [],
        notifications: notes,
        sosRequests: sos.data.sosRequests || []
      });
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load citizen portal data"));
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

  const requestGpsLocation = () => {
    if (!navigator?.geolocation) {
      setGpsState({
        status: "unsupported",
        latitude: null,
        longitude: null,
        message: "Browser GPS is unavailable. Enter your location manually below."
      });
      return;
    }

    setGpsState({ status: "loading", latitude: null, longitude: null, message: "Requesting GPS permission..." });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsState({
          status: "granted",
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          message: "GPS coordinates captured."
        });
      },
      () => {
        setGpsState({
          status: "denied",
          latitude: null,
          longitude: null,
          message: "Location permission denied or unavailable. Enter your location description manually."
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const openSosConfirm = () => {
    setError("");
    sosForm.reset({ description: "", locationLabel: "" });
    setGpsState({ status: "idle", latitude: null, longitude: null, message: "" });
    setSosModalOpen(true);
  };

  const submitMultipart = async (actionKey, endpoint, values, fileKey, reset, successMessage, onDone) => {
    try {
      setError("");
      setSuccess("");
      setSubmitting(actionKey);
      const formData = new FormData();
      Object.entries(values).forEach(([key, value]) => {
        if (value instanceof FileList) {
          Array.from(value).forEach((file) => formData.append(fileKey, file));
        } else if (typeof value === "boolean") {
          formData.append(key, String(value));
        } else if (value !== undefined && value !== null && value !== "") {
          formData.append(key, value);
        }
      });
      const res = await api.post(endpoint, formData, { headers: { "Content-Type": "multipart/form-data" } });
      reset();
      await load();
      setSuccess(successMessage);
      onDone?.(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Submission failed"));
    } finally {
      setSubmitting("");
    }
  };

  const handleTrackComplaint = async (e) => {
    e.preventDefault();
    const id = trackingQuery.trim();
    if (!id) return;
    try {
      setError("");
      setSubmitting("track-complaint");
      const res = await api.get(`/complaints/track/${encodeURIComponent(id)}`);
      setSelectedType("complaint");
      setSelectedRecord(res.data.complaint);
    } catch (err) {
      setError(getErrorMessage(err, "Complaint tracking ID not found"));
    } finally {
      setSubmitting("");
    }
  };

  const handleTrackFir = async (e) => {
    e.preventDefault();
    const id = firTrackingQuery.trim();
    if (!id) return;
    try {
      setError("");
      setSubmitting("track-fir");
      const res = await api.get(`/fir/track/${encodeURIComponent(id)}`);
      setSelectedType("fir");
      setSelectedRecord(res.data.fir);
    } catch (err) {
      setError(getErrorMessage(err, "FIR ID not found"));
    } finally {
      setSubmitting("");
    }
  };

  const handleSosSubmit = async (values) => {
    try {
      setError("");
      setSuccess("");
      setSubmitting("sos");
      const payload = {
        description: values.description,
        ...(values.locationLabel ? { locationLabel: values.locationLabel } : {}),
        ...(gpsState.latitude !== null && gpsState.longitude !== null
          ? { latitude: gpsState.latitude, longitude: gpsState.longitude }
          : {})
      };
      const res = await api.post("/sos", payload);
      setSosModalOpen(false);
      sosForm.reset();
      await load();
      setSuccess(
        `Emergency SOS ${res.data.sosRequest.sosId} logged (College Project Demonstration — does not contact real emergency services).`
      );
    } catch (err) {
      setError(getErrorMessage(err, "Unable to trigger Emergency SOS"));
    } finally {
      setSubmitting("");
    }
  };

  const handleCancelSos = async (id) => {
    try {
      setError("");
      setSuccess("");
      setSubmitting(`cancel-sos-${id}`);
      await api.patch(`/sos/${id}/cancel`);
      await load();
      setSuccess("SOS request cancelled.");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to cancel SOS request"));
    } finally {
      setSubmitting("");
    }
  };

  const handleLostSearch = async (e) => {
    e.preventDefault();
    try {
      setError("");
      setSubmitting("lost-search");
      const res = await api.get(
        `/lost-found/search?itemType=${encodeURIComponent(lostSearchType)}&query=${encodeURIComponent(lostSearchQuery.trim())}`
      );
      setSearchResults(res.data.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to search lost & found registry"));
    } finally {
      setSubmitting("");
    }
  };

  const getComplaintStatus = (item) => item.caseRef?.status || item.status;

  const filteredComplaints = useMemo(() => {
    const q = complaintSearch.trim().toLowerCase();
    return data.complaints.filter((item) => {
      const status = getComplaintStatus(item);
      const matchesStatus = complaintStatusFilter === "all" || status === complaintStatusFilter;
      const matchesQuery =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.trackingId?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q) ||
        item.location?.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [data.complaints, complaintSearch, complaintStatusFilter]);

  const filteredFirs = useMemo(() => {
    const q = firSearch.trim().toLowerCase();
    return data.firs.filter(
      (item) =>
        !q ||
        item.subject?.toLowerCase().includes(q) ||
        item.firId?.toLowerCase().includes(q) ||
        item.incidentLocation?.toLowerCase().includes(q)
    );
  }, [data.firs, firSearch]);

  if (initialLoading) {
    return <LoadingSkeleton />;
  }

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

      {acknowledgedComplaint ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-blue-500/40 bg-blue-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
            <div>
              <p className="text-sm font-semibold text-white">Complaint Acknowledgement Receipt</p>
              <p className="mt-1 text-xs text-slate-300">
                Your complaint <span className="font-semibold text-white">"{acknowledgedComplaint.title}"</span> has been registered with unique Tracking ID:{" "}
                <span className="rounded bg-blue-600/30 px-2 py-0.5 font-mono font-bold text-blue-200">
                  {acknowledgedComplaint.trackingId}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedType("complaint");
                setSelectedRecord(acknowledgedComplaint);
              }}
              className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              View Timeline
            </button>
            <button
              type="button"
              onClick={() => setAcknowledgedComplaint(null)}
              className="rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {tab === "overview" && (
        <div className="space-y-6">
          {/* Prominent Emergency SOS Action Bar */}
          <div className="flex flex-col gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-lg shadow-rose-600/30">
                <Siren className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Emergency SOS Assistance</h2>
                <p className="mt-0.5 text-xs text-rose-200/90">
                  Send an immediate GPS-tagged SOS alert to OPSS command. College-project demonstration only — does not contact real emergency services.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openSosConfirm}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-rose-600/25 transition-colors hover:bg-rose-500"
            >
              <AlertOctagon className="h-4 w-4" />
              Emergency SOS
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Complaints Filed"
              value={data.complaints.length}
              subtitle="OPSS tracking timeline"
              icon={FileText}
              tone="blue"
            />
            <StatCard
              label="Emergency SOS"
              value={data.sosRequests.length}
              subtitle="Logged SOS requests"
              icon={Siren}
              tone="rose"
            />
            <StatCard
              label="FIR Applications"
              value={data.firs.length}
              subtitle="First Information Reports"
              icon={ShieldAlert}
              tone="amber"
            />
            <StatCard
              label="Certificates"
              value={data.certificates.length}
              subtitle="Police clearance requests"
              icon={Award}
              tone="emerald"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <SectionCard
              title="Recent Complaints & Tracking Timeline"
              subtitle="Click any complaint to view its full 5-stage tracking timeline"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("complaints")}
                  className="text-xs font-semibold text-blue-400 hover:underline"
                >
                  View all
                </button>
              }
            >
              {data.complaints.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No complaints filed yet"
                  description="Submit a digital complaint and receive an instant OPSS tracking ID."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate("complaints");
                        setFileComplaintModal(true);
                      }}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      File a complaint
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {data.complaints.slice(0, 4).map((item) => (
                    <div
                      key={item._id}
                      onClick={() => {
                        setSelectedType("complaint");
                        setSelectedRecord(item);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0B1120] p-4 transition-colors hover:border-blue-500/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-400">{item.trackingId}</span>
                          {item.emergency ? <StatusBadge value="Emergency" /> : null}
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-white">{item.title}</p>
                        <p className="text-xs text-slate-400">
                          {item.category} • {item.location}
                        </p>
                      </div>
                      <StatusBadge value={getComplaintStatus(item)} />
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard title="Quick Services" subtitle="Direct portal actions">
              <div className="grid gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("complaints");
                    setFileComplaintModal(true);
                  }}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] px-4 py-3 text-left text-sm font-semibold text-slate-200 transition-colors hover:border-blue-500/40 hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <FilePlus2 className="h-4 w-4 text-blue-400" />
                    File a New Complaint
                  </span>
                  <span className="text-xs text-slate-500">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("sos")}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] px-4 py-3 text-left text-sm font-semibold text-slate-200 transition-colors hover:border-rose-500/40 hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <Siren className="h-4 w-4 text-rose-400" />
                    View SOS Request History
                  </span>
                  <span className="text-xs text-slate-500">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("fir")}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] px-4 py-3 text-left text-sm font-semibold text-slate-200 transition-colors hover:border-blue-500/40 hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldAlert className="h-4 w-4 text-blue-400" />
                    Register or Track FIR
                  </span>
                  <span className="text-xs text-slate-500">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("certificate")}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] px-4 py-3 text-left text-sm font-semibold text-slate-200 transition-colors hover:border-blue-500/40 hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <Award className="h-4 w-4 text-blue-400" />
                    Apply Clearance Certificate
                  </span>
                  <span className="text-xs text-slate-500">→</span>
                </button>
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {tab === "sos" && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Emergency SOS Request System</h2>
              <p className="mt-1 text-sm text-rose-200/90">
                College-project demonstration only: submitting an SOS logs a real database request with optional GPS coordinates and notifies OPSS staff, but does NOT contact real police or emergency services.
              </p>
            </div>
            <button
              type="button"
              onClick={openSosConfirm}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-500"
            >
              <Siren className="h-4 w-4" />
              Trigger Emergency SOS
            </button>
          </div>

          <SectionCard title="My SOS Request History" subtitle={`${data.sosRequests.length} SOS request${data.sosRequests.length === 1 ? "" : "s"}`}>
            <DataTable
              rows={data.sosRequests}
              emptyTitle="No SOS requests logged"
              emptyDescription="Your Emergency SOS requests, GPS coordinates, and officer responses will appear here."
              columns={[
                {
                  key: "sosId",
                  label: "SOS ID",
                  render: (row) => <span className="font-mono text-xs font-bold text-rose-400">{row.sosId}</span>
                },
                {
                  key: "description",
                  label: "Emergency Details",
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-white">{row.description}</p>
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
                  key: "officer",
                  label: "Assigned Officer",
                  render: (row) => row.officer?.fullName || <span className="text-xs text-slate-500">Unassigned</span>
                },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => <StatusBadge value={row.status} />
                },
                {
                  key: "createdAt",
                  label: "Requested At",
                  render: (row) => (
                    <span className="text-xs text-slate-400">
                      {row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}
                    </span>
                  )
                },
                {
                  key: "actions",
                  label: "Action",
                  render: (row) =>
                    !["Resolved", "Cancelled"].includes(row.status) ? (
                      <button
                        type="button"
                        disabled={submitting === `cancel-sos-${row._id}`}
                        onClick={() => handleCancelSos(row._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Closed</span>
                    )
                }
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === "complaints" && (
        <div className="space-y-6">
          <SectionCard
            title="Track Complaint by Tracking ID"
            subtitle="Search using your OPSS-YYYY-000001 tracking ID to view live timeline stages"
          >
            <form onSubmit={handleTrackComplaint} className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  placeholder="Enter tracking ID (e.g., OPSS-2026-000001)"
                  className="w-full rounded-xl pl-10 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting === "track-complaint"}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {submitting === "track-complaint" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Track Complaint
              </button>
            </form>
          </SectionCard>

          <SectionCard
            title="My Complaints"
            subtitle={`${data.complaints.length} total complaint${data.complaints.length === 1 ? "" : "s"}`}
            action={
              <button
                type="button"
                onClick={() => setFileComplaintModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-glow hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                File Complaint
              </button>
            }
          >
            <DataTable
              rows={filteredComplaints}
              searchValue={complaintSearch}
              onSearchChange={setComplaintSearch}
              searchPlaceholder="Search by OPSS tracking ID, title, or location..."
              filters={
                <div className="flex flex-wrap gap-1.5">
                  {["all", "Pending", "Under Investigation", "Resolved"].map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setComplaintStatusFilter(status)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                        complaintStatusFilter === status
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
                  key: "trackingId",
                  label: "Tracking ID",
                  render: (row) => (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-400">{row.trackingId}</span>
                      {row.emergency ? <StatusBadge value="Emergency" /> : null}
                    </div>
                  )
                },
                {
                  key: "title",
                  label: "Subject",
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-white">{row.title}</p>
                      <p className="text-xs text-slate-400">{row.category}</p>
                    </div>
                  )
                },
                { key: "location", label: "Location" },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => <StatusBadge value={getComplaintStatus(row)} />
                },
                {
                  key: "actions",
                  label: "Timeline & Details",
                  render: (row) => (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedType("complaint");
                        setSelectedRecord(row);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Timeline
                    </button>
                  )
                }
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === "fir" && (
        <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <SectionCard title="File First Information Report (FIR)" subtitle="Official incident registration">
            <form
              className="space-y-4"
              onSubmit={firForm.handleSubmit((values) =>
                submitMultipart("fir", "/fir", values, "attachments", firForm.reset, "FIR submitted successfully.")
              )}
            >
              <input className="w-full rounded-xl text-sm" placeholder="FIR Subject" {...firForm.register("subject", { required: true })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <input className="w-full rounded-xl text-sm" type="date" {...firForm.register("incidentDate", { required: true })} />
                <input
                  className="w-full rounded-xl text-sm"
                  placeholder="Incident location"
                  {...firForm.register("incidentLocation", { required: true })}
                />
              </div>
              <textarea
                className="w-full rounded-xl text-sm"
                rows="4"
                placeholder="Complete incident details"
                {...firForm.register("details", { required: true })}
              />
              <input
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] p-2 text-sm text-slate-300"
                type="file"
                multiple
                {...firForm.register("attachments")}
              />
              <button
                type="submit"
                disabled={submitting === "fir"}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {submitting === "fir" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting === "fir" ? "Submitting FIR..." : "Submit FIR"}
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Track FIR by FIR ID" subtitle="Verify status and assigned investigating officer">
            <form onSubmit={handleTrackFir} className="mb-6 flex flex-col gap-3 sm:flex-row">
              <input
                value={firTrackingQuery}
                onChange={(e) => setFirTrackingQuery(e.target.value)}
                placeholder="Enter FIR ID (e.g., FIR-20260409-1002)"
                className="flex-1 rounded-xl text-sm"
              />
              <button
                type="submit"
                disabled={submitting === "track-fir"}
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {submitting === "track-fir" ? "Searching..." : "Track FIR"}
              </button>
            </form>

            <DataTable
              rows={filteredFirs}
              searchValue={firSearch}
              onSearchChange={setFirSearch}
              searchPlaceholder="Filter your FIRs..."
              columns={[
                {
                  key: "firId",
                  label: "FIR ID",
                  render: (row) => <span className="font-mono text-xs font-semibold text-blue-400">{row.firId}</span>
                },
                { key: "subject", label: "Subject", render: (row) => <span className="font-semibold text-white">{row.subject}</span> },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => <StatusBadge value={row.caseRef?.status || row.status} />
                },
                {
                  key: "actions",
                  label: "View",
                  render: (row) => (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedType("fir");
                        setSelectedRecord(row);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </button>
                  )
                }
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === "certificate" && (
        <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
          <SectionCard title="Apply for Clearance Certificate" subtitle="Request an official Police Clearance Certificate (PCC)">
            <form
              className="space-y-4"
              onSubmit={certificateForm.handleSubmit(async (values) => {
                try {
                  setError("");
                  setSuccess("");
                  setSubmitting("certificate");
                  await api.post("/certificate", values);
                  certificateForm.reset();
                  await load();
                  setSuccess("Clearance certificate application submitted.");
                } catch (err) {
                  setError(getErrorMessage(err, "Unable to apply for certificate"));
                } finally {
                  setSubmitting("");
                }
              })}
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Purpose
                </label>
                <input
                  className="w-full rounded-xl text-sm"
                  placeholder="Employment, Visa, Passport, etc."
                  {...certificateForm.register("purpose", { required: true })}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Verification Address
                </label>
                <textarea
                  className="w-full rounded-xl text-sm"
                  rows="4"
                  placeholder="Full residential address for verification"
                  {...certificateForm.register("address", { required: true })}
                />
              </div>
              <button
                type="submit"
                disabled={submitting === "certificate"}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {submitting === "certificate" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting === "certificate" ? "Submitting..." : "Submit Application"}
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Certificate Applications" subtitle="Download signed PDF once approved by administration">
            <DataTable
              rows={data.certificates}
              emptyTitle="No certificate applications"
              emptyDescription="Your submitted Police Clearance Certificate applications will appear here."
              columns={[
                {
                  key: "applicationId",
                  label: "Application ID",
                  render: (row) => <span className="font-mono text-xs font-semibold text-blue-400">{row.applicationId}</span>
                },
                {
                  key: "purpose",
                  label: "Purpose",
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-white">{row.purpose}</p>
                      <p className="text-xs text-slate-400">{row.address}</p>
                    </div>
                  )
                },
                { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "pdfUrl",
                  label: "Document",
                  render: (row) =>
                    row.pdfUrl ? (
                      <a
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/25"
                        href={`${SERVER_ORIGIN}${row.pdfUrl}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">{row.status === "Rejected" ? "Rejected" : "Pending approval"}</span>
                    )
                }
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === "lost-found" && (
        <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
          <SectionCard title="Report Lost or Found Item" subtitle="Submit item details with optional photo">
            <form
              className="space-y-4"
              onSubmit={lostForm.handleSubmit((values) =>
                submitMultipart(
                  "lost-found",
                  "/lost-found",
                  values,
                  "image",
                  () => lostForm.reset({ itemType: "lost" }),
                  "Lost & Found report submitted."
                )
              )}
            >
              <input className="w-full rounded-xl text-sm" placeholder="Item name" {...lostForm.register("itemName", { required: true })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <select className="w-full rounded-xl text-sm" {...lostForm.register("itemType")}>
                  <option value="lost">Lost Item</option>
                  <option value="found">Found Item</option>
                </select>
                <input className="w-full rounded-xl text-sm" type="date" {...lostForm.register("date", { required: true })} />
              </div>
              <input className="w-full rounded-xl text-sm" placeholder="Location" {...lostForm.register("location", { required: true })} />
              <textarea
                className="w-full rounded-xl text-sm"
                rows="3"
                placeholder="Identifying description"
                {...lostForm.register("description", { required: true })}
              />
              <input
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] p-2 text-sm text-slate-300"
                type="file"
                {...lostForm.register("image")}
              />
              <button
                type="submit"
                disabled={submitting === "lost-found"}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {submitting === "lost-found" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting === "lost-found" ? "Submitting..." : "Submit Report"}
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Search Lost & Found Registry" subtitle="Search public reports or review your submissions">
            <form onSubmit={handleLostSearch} className="mb-5 flex flex-col gap-3 sm:flex-row">
              <select
                value={lostSearchType}
                onChange={(e) => setLostSearchType(e.target.value)}
                className="rounded-xl text-sm"
              >
                <option value="found">Found Items</option>
                <option value="lost">Lost Items</option>
              </select>
              <input
                value={lostSearchQuery}
                onChange={(e) => setLostSearchQuery(e.target.value)}
                placeholder="Search item name, description, or location..."
                className="flex-1 rounded-xl text-sm"
              />
              <button
                type="submit"
                disabled={submitting === "lost-search"}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Search
              </button>
              {searchResults !== null ? (
                <button
                  type="button"
                  onClick={() => setSearchResults(null)}
                  className="rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  Show Mine
                </button>
              ) : null}
            </form>

            <DataTable
              rows={searchResults !== null ? searchResults : data.items}
              emptyTitle={searchResults !== null ? "No matching items found" : "No items reported yet"}
              emptyDescription="Submitted lost and found items will appear here."
              columns={[
                {
                  key: "itemName",
                  label: "Item",
                  render: (row) => (
                    <div>
                      <p className="font-semibold text-white">{row.itemName}</p>
                      <p className="line-clamp-1 text-xs text-slate-400">{row.description}</p>
                    </div>
                  )
                },
                { key: "itemType", label: "Type", render: (row) => <StatusBadge value={row.itemType} /> },
                { key: "location", label: "Location" },
                { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "imageUrl",
                  label: "Photo",
                  render: (row) =>
                    row.imageUrl ? (
                      <a
                        href={`${SERVER_ORIGIN}${row.imageUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">None</span>
                    )
                }
              ]}
            />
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

      {/* File Complaint Modal */}
      <Modal
        open={fileComplaintModal}
        onClose={() => setFileComplaintModal(false)}
        title="File a New Complaint"
        subtitle="Provide incident details and optional evidence attachments (up to 4 files)"
      >
        <form
          className="space-y-4"
          onSubmit={complaintForm.handleSubmit((values) =>
            submitMultipart(
              "complaint",
              "/complaints",
              values,
              "attachments",
              () => complaintForm.reset({ category: "Theft", emergency: false }),
              "Complaint submitted successfully.",
              (resData) => {
                setFileComplaintModal(false);
                if (resData?.complaint) setAcknowledgedComplaint(resData.complaint);
              }
            )
          )}
        >
          <input className="w-full rounded-xl text-sm" placeholder="Complaint title" {...complaintForm.register("title", { required: true })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <select className="w-full rounded-xl text-sm" {...complaintForm.register("category", { required: true })}>
              {complaintCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input className="w-full rounded-xl text-sm" placeholder="Incident location" {...complaintForm.register("location", { required: true })} />
          </div>
          <textarea
            className="w-full rounded-xl text-sm"
            rows="4"
            placeholder="Describe what happened..."
            {...complaintForm.register("description", { required: true })}
          />
          <input
            className="w-full rounded-xl border border-white/15 bg-[#0B1120] p-2 text-sm text-slate-300"
            type="file"
            multiple
            {...complaintForm.register("attachments")}
          />
          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0B1120] p-3 text-sm text-slate-300">
            <input type="checkbox" className="rounded border-white/20 bg-[#080D19] text-rose-600" {...complaintForm.register("emergency")} />
            <span>Mark as urgent / emergency priority</span>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFileComplaintModal(false)}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting === "complaint"}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {submitting === "complaint" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {submitting === "complaint" ? "Submitting..." : "Submit Complaint"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complaint / FIR Detail Modal with Timeline */}
      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedType === "fir" ? selectedRecord?.subject : selectedRecord?.title}
        subtitle={selectedType === "fir" ? `FIR ID: ${selectedRecord?.firId}` : `Tracking ID: ${selectedRecord?.trackingId}`}
        maxWidth="max-w-3xl"
      >
        {selectedRecord ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={selectedRecord.caseRef?.status || selectedRecord.status} />
              {selectedRecord.emergency ? <StatusBadge value="Emergency" /> : null}
              {selectedRecord.category ? (
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
                  {selectedRecord.category}
                </span>
              ) : null}
            </div>

            <div className="grid gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Location</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-white">
                  <MapPin className="h-3.5 w-3.5 text-blue-400" />
                  {selectedRecord.incidentLocation || selectedRecord.location}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Assigned Officer</p>
                <p className="mt-1 text-sm font-medium text-white">
                  {selectedRecord.caseRef?.assignedOfficer
                    ? `${selectedRecord.caseRef.assignedOfficer.fullName}${
                        selectedRecord.caseRef.assignedOfficer.stationName
                          ? ` (${selectedRecord.caseRef.assignedOfficer.stationName})`
                          : ""
                      }`
                    : "Awaiting assignment"}
                </p>
              </div>
            </div>

            {selectedRecord.caseRef?.timeline?.length > 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4">
                <ComplaintTimeline timeline={selectedRecord.caseRef.timeline} />
              </div>
            ) : null}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Incident Description</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                {selectedRecord.details || selectedRecord.description}
              </p>
            </div>

            {selectedRecord.attachments?.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Attachments</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {selectedRecord.attachments.map((fileUrl, idx) => (
                    <a
                      key={fileUrl}
                      href={`${SERVER_ORIGIN}${fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Evidence #{idx + 1}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedRecord.caseRef?.citizenMessages?.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Officer Messages</p>
                <div className="mt-2 space-y-2">
                  {selectedRecord.caseRef.citizenMessages.map((msg, i) => (
                    <div key={i} className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-slate-200">
                      <p>{msg.message}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Emergency SOS Confirmation Modal */}
      <Modal
        open={sosModalOpen}
        onClose={() => setSosModalOpen(false)}
        title="Confirm Emergency SOS"
        subtitle="Creates a persistent SOS alert for OPSS officers and administrators"
      >
        <form className="space-y-4" onSubmit={sosForm.handleSubmit(handleSosSubmit)}>
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
            <strong>College Project Demonstration Notice:</strong> This Emergency SOS feature is a demonstration for OPSS and does <strong>not</strong> contact real police, ambulance, or emergency services.
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">GPS Location</span>
              <button
                type="button"
                onClick={requestGpsLocation}
                disabled={gpsState.status === "loading"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {gpsState.status === "loading" ? "Capturing GPS..." : "Capture GPS Location"}
              </button>
            </div>
            {gpsState.latitude !== null && gpsState.longitude !== null ? (
              <p className="font-mono text-xs text-emerald-300">
                Captured: {gpsState.latitude}, {gpsState.longitude}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                {gpsState.message || "Click 'Capture GPS Location' to share browser coordinates (optional)."}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Location Description (Optional)
            </label>
            <input
              className="w-full rounded-xl text-sm"
              placeholder="Landmark, street, or building"
              {...sosForm.register("locationLabel")}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Emergency Description *
            </label>
            <textarea
              className="w-full rounded-xl text-sm"
              rows="3"
              placeholder="Describe the emergency situation (min 5 characters)..."
              {...sosForm.register("description", {
                required: "Please describe the emergency",
                minLength: { value: 5, message: "Description must be at least 5 characters" }
              })}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSosModalOpen(false)}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting === "sos"}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {submitting === "sos" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4" />}
              {submitting === "sos" ? "Sending SOS..." : "Confirm & Send SOS"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CitizenPanel;
