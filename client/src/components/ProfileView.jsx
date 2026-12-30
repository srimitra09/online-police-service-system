import { useEffect, useState } from "react";
import { BadgeCheck, Building2, Calendar, Mail, MapPin, Phone, RefreshCw, Shield, UserCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../lib/api";
import SectionCard from "./SectionCard";
import StatusBadge from "./StatusBadge";

const ProfileView = () => {
  const { user, refreshProfile } = useAuth();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const handleRefresh = async (silent = false) => {
    try {
      setSyncing(true);
      setError("");
      await refreshProfile();
      if (!silent) setStatusMsg("Profile synchronized with server.");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to refresh profile"));
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    handleRefresh(true);
  }, []);

  if (!user) return null;

  const details = [
    { label: "Email Address", value: user.email, icon: Mail },
    { label: "Mobile Number", value: user.phone, icon: Phone },
    { label: "Residential / Office Address", value: user.address || "Not provided", icon: MapPin },
    { label: "Account Role", value: user.role, icon: Shield },
    ...(user.stationName ? [{ label: "Assigned Station", value: user.stationName, icon: Building2 }] : []),
    ...(user.badgeNumber ? [{ label: "Badge Number", value: user.badgeNumber, icon: BadgeCheck }] : []),
    {
      label: "Member Since",
      value: user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "Active",
      icon: Calendar
    }
  ];

  return (
    <div className="space-y-6 animate-fade-slide">
      {error ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/15 p-3 text-sm text-rose-300">{error}</p>
      ) : null}
      {statusMsg ? (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 p-3 text-sm text-emerald-300">
          {statusMsg}
        </p>
      ) : null}

      <SectionCard
        title="Account Profile"
        subtitle="Verified digital identity and access permissions"
        action={
          <button
            type="button"
            disabled={syncing}
            onClick={() => handleRefresh(false)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B1120] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Refresh profile"}
          </button>
        }
      >
        <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-[#0B1120] p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-glow">
              {String(user.fullName || "U")
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()}
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">{user.fullName}</h3>
              <p className="text-sm text-slate-400">{user.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={user.role} />
            <StatusBadge value={user.isVerified ? "Verified" : "Unverified"} />
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {details.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-xl border border-white/10 bg-[#0B1120]/70 p-4">
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Icon className="h-3.5 w-3.5 text-blue-400" />
                  {item.label}
                </div>
                <p className="mt-2 break-words text-sm font-semibold capitalize text-white">{item.value}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-blue-500/20 bg-blue-500/10 p-4 text-sm text-slate-300">
          <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
          <div>
            <p className="font-semibold text-white">Security & Session Protection</p>
            <p className="mt-0.5 text-xs text-slate-400">
              Your account is protected with signed JWT tokens and role-based access control. Use Forgot Password on the login modal if you ever need to rotate your password.
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

export default ProfileView;
