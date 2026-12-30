import { useState } from "react";
import { Bell, ChevronRight, LogOut, Menu, ShieldCheck, X } from "lucide-react";

const roleTitles = {
  citizen: "Citizen Services Portal",
  police: "Law Enforcement Operations",
  admin: "Command & Administration"
};

const AppShell = ({
  user,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  unreadCount = 0,
  notificationsTabId,
  children
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentItem = navItems.find((item) => item.id === activeTab) || navItems[0];

  const handleSelect = (id) => {
    onTabChange(id);
    setMobileOpen(false);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col border-r border-white/10 bg-[#0B1120] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow-glow">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">OPSS Portal</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-blue-400">
              {user.role} workspace
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pt-5 pb-2">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
          {roleTitles[user.role] || "Portal Navigation"}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? "bg-blue-600 text-white shadow-glow"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${isActive ? "text-white" : "text-slate-400 group-hover:text-blue-400"}`} />
                {item.label}
              </span>
              {item.badge > 0 ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    isActive ? "bg-white/20 text-white" : "bg-blue-500/20 text-blue-300"
                  }`}
                >
                  {item.badge}
                </span>
              ) : isActive ? (
                <ChevronRight className="h-4 w-4 text-white/70" />
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-xl border border-white/10 bg-[#0F1629] p-3">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0F1629] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-rose-500/50 hover:bg-rose-600/90 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#080D19] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-[#04070F]/80 backdrop-blur-sm lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="h-full w-72 max-w-[85vw] shadow-2xl">
            <SidebarContent />
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080D19]/85 px-4 py-3.5 backdrop-blur-md md:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-white/10 bg-[#0F1629] p-2 text-slate-200 hover:bg-white/10 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  <span className="capitalize">{user.role} Portal</span>
                  <span>/</span>
                  <span className="text-blue-400">{currentItem?.label}</span>
                </div>
                <h1 className="text-lg font-bold text-white sm:text-xl">
                  {currentItem?.title || currentItem?.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {notificationsTabId ? (
                <button
                  type="button"
                  onClick={() => handleSelect(notificationsTabId)}
                  className="relative rounded-xl border border-white/10 bg-[#0F1629] p-2.5 text-slate-300 transition-colors hover:border-blue-500/40 hover:text-white"
                  title="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  ) : null}
                </button>
              ) : null}

              <div className="hidden items-center gap-2.5 rounded-xl border border-white/10 bg-[#0F1629] px-3 py-1.5 sm:flex">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                  {String(user.fullName || "U")[0].toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-white">{user.fullName}</p>
                  <p className="text-[11px] capitalize text-slate-400">{user.role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0F1629] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-rose-500/40 hover:bg-rose-600 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppShell;
