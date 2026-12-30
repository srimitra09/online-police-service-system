import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  Bell,
  Briefcase,
  ClipboardList,
  FileCheck2,
  FileSearch,
  FileText,
  History,
  LayoutDashboard,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Siren,
  User,
  Users,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { connectSocket, disconnectSocket } from "../lib/socket";
import AppShell from "../components/AppShell";
import CitizenPanel from "../sections/CitizenPanel";
import PolicePanel from "../sections/PolicePanel";
import AdminPanel from "../sections/AdminPanel";

const DashboardPage = () => {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState("overview");
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveAlert, setLiveAlert] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("opss_token");
    if (!token || !user) return undefined;

    const socket = connectSocket(token);
    if (!socket) return undefined;

    socket.on("notification:new", (note) => {
      setUnreadCount((prev) => prev + 1);
      setLiveAlert(note);
      window.dispatchEvent(new CustomEvent("opss:realtime", { detail: { type: "notification", payload: note } }));
    });

    socket.on("sos:updated", (sos) => {
      window.dispatchEvent(new CustomEvent("opss:realtime", { detail: { type: "sos", payload: sos } }));
    });

    socket.on("case:updated", (caseRecord) => {
      window.dispatchEvent(new CustomEvent("opss:realtime", { detail: { type: "case", payload: caseRecord } }));
    });

    return () => {
      disconnectSocket();
    };
  }, [user?._id]);

  useEffect(() => {
    if (!liveAlert) return undefined;
    const timer = setTimeout(() => setLiveAlert(null), 6000);
    return () => clearTimeout(timer);
  }, [liveAlert]);

  const navItems = useMemo(() => {
    if (user.role === "citizen") {
      return [
        { id: "overview", label: "Overview", title: "Citizen Dashboard", icon: LayoutDashboard },
        { id: "sos", label: "Emergency SOS", title: "Emergency SOS System", icon: Siren },
        { id: "complaints", label: "Complaints", title: "Complaints & Tracking", icon: FileText },
        { id: "fir", label: "FIR", title: "FIR Registry & Tracking", icon: ShieldAlert },
        { id: "certificate", label: "Certificates", title: "Police Clearance Certificates", icon: Award },
        { id: "lost-found", label: "Lost and Found", title: "Lost & Found Registry", icon: Search },
        { id: "notifications", label: "Notifications", title: "Notifications", icon: Bell, badge: unreadCount },
        { id: "profile", label: "Profile", title: "Profile Management", icon: User }
      ];
    }

    if (user.role === "police") {
      return [
        { id: "overview", label: "Overview", title: "Police Operations Overview", icon: LayoutDashboard },
        { id: "sos", label: "Emergency SOS", title: "Incoming & Assigned SOS Alerts", icon: Siren },
        { id: "cases", label: "Assigned Cases", title: "Assigned Cases Queue", icon: Briefcase },
        { id: "fir", label: "FIR Management", title: "Assigned FIR Management", icon: FileCheck2 },
        { id: "investigation", label: "Investigation", title: "Active Case Investigation", icon: FileSearch },
        { id: "notifications", label: "Notifications", title: "Officer Notifications", icon: Bell, badge: unreadCount },
        { id: "profile", label: "Profile", title: "Officer Profile", icon: User }
      ];
    }

    return [
      { id: "overview", label: "Overview", title: "Administration Overview", icon: LayoutDashboard },
      { id: "sos", label: "Emergency SOS", title: "Emergency SOS Monitor", icon: Siren },
      { id: "users", label: "User Management", title: "User Directory & Access", icon: Users },
      { id: "police", label: "Police Management", title: "Police Force Management", icon: Shield },
      { id: "cases", label: "Case Assignment", title: "Complaint & Case Assignment", icon: ClipboardList },
      { id: "reports", label: "Reports", title: "Operational Analytics & Reports", icon: BarChart3 },
      { id: "certificates", label: "Certificates", title: "Clearance Certificate Approval", icon: Award },
      { id: "audit-logs", label: "Audit Logs", title: "Administrative Audit Trail", icon: History },
      { id: "notifications", label: "Notifications", title: "System Alerts", icon: Bell, badge: unreadCount },
      { id: "settings", label: "Settings", title: "System Configuration", icon: Settings },
      { id: "profile", label: "Profile", title: "Administrator Profile", icon: User }
    ];
  }, [user.role, unreadCount]);

  return (
    <>
      <AppShell
        user={user}
        navItems={navItems}
        activeTab={tab}
        onTabChange={setTab}
        onLogout={logout}
        unreadCount={unreadCount}
        notificationsTabId="notifications"
      >
        {user.role === "citizen" ? (
          <CitizenPanel tab={tab} onNavigate={setTab} onUnreadChange={setUnreadCount} />
        ) : null}
        {user.role === "police" ? (
          <PolicePanel tab={tab} onNavigate={setTab} onUnreadChange={setUnreadCount} />
        ) : null}
        {user.role === "admin" ? (
          <AdminPanel tab={tab} onNavigate={setTab} onUnreadChange={setUnreadCount} />
        ) : null}
      </AppShell>

      {liveAlert ? (
        <div className="fixed bottom-5 right-5 z-50 w-full max-w-sm rounded-2xl border border-blue-500/40 bg-[#0F1629] p-4 shadow-panel animate-fade-slide">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">Live Notification</p>
              <p className="mt-1 text-sm font-semibold text-white">{liveAlert.title}</p>
              <p className="mt-0.5 text-xs text-slate-300">{liveAlert.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default DashboardPage;
