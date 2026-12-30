import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  FilePlus2,
  FileSearch,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Menu,
  PackageSearch,
  Phone,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Smartphone,
  User,
  X
} from "lucide-react";
import api, { getErrorMessage } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const roles = [
  { label: "Citizen", value: "citizen" },
  { label: "Police Officer", value: "police" },
  { label: "Administrator", value: "admin" }
];

const services = [
  {
    title: "Online Complaint Registration",
    description: "Submit structured civic complaints with digital evidence attachments and receive an instant tracking ID.",
    icon: FilePlus2
  },
  {
    title: "FIR Management",
    description: "File First Information Reports electronically and follow official officer intake and investigation updates.",
    icon: ShieldAlert
  },
  {
    title: "Police Clearance Certificate",
    description: "Apply online for employment, visa, or verification clearance and download your signed PDF certificate.",
    icon: Award
  },
  {
    title: "Lost and Found",
    description: "Report lost belongings or recovered items with photos and search the public municipal registry.",
    icon: PackageSearch
  },
  {
    title: "Complaint Tracking",
    description: "Check real-time case status, assigned officer details, and official communications anytime.",
    icon: FileSearch
  },
  {
    title: "Emergency Assistance",
    description: "Dispatch urgent high-priority SOS alerts directly into the police command queue in seconds.",
    icon: Siren
  }
];

const steps = [
  {
    num: "01",
    title: "Register or Login",
    description: "Create a Citizen, Police Officer, or Admin account protected by Gmail OTP verification and JWT security."
  },
  {
    num: "02",
    title: "Access Police Services",
    description: "File complaints or FIRs, apply for clearance certificates, report lost property, or trigger emergency SOS."
  },
  {
    num: "03",
    title: "Track Applications & Updates",
    description: "Monitor live case progress, view investigating officer notes, and download approved clearance PDFs."
  }
];

const inputClass =
  "w-full rounded-xl border border-white/15 bg-[#0B1120] pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-blue-500 focus:ring-blue-500";

const AuthPage = () => {
  const { login, register, loading } = useAuth();

  // Landing Page State
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publicStats, setPublicStats] = useState(null);
  const [apiHealthy, setApiHealthy] = useState(null);

  // Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState("login");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submittingAction, setSubmittingAction] = useState("");

  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showRegisterPass, setShowRegisterPass] = useState(false);
  const [showResetPass, setShowResetPass] = useState(false);

  const [recoveryChannel, setRecoveryChannel] = useState("email");
  const [forgotStep, setForgotStep] = useState("request");
  const [resetTarget, setResetTarget] = useState({ channel: "email", email: "", phone: "" });
  const [resetToken, setResetToken] = useState("");
  const [resetCooldown, setResetCooldown] = useState(0);

  const loginForm = useForm({ defaultValues: { role: "citizen" } });
  const registerForm = useForm({ defaultValues: { role: "citizen" } });
  const verifyForm = useForm();
  const forgotRequestForm = useForm();
  const forgotVerifyForm = useForm();
  const resetPasswordForm = useForm();

  useEffect(() => {
    let active = true;
    const fetchPlatformData = async () => {
      try {
        const [healthRes, statsRes] = await Promise.all([
          api.get("/health"),
          api.get("/public/stats")
        ]);
        if (!active) return;
        setApiHealthy(Boolean(healthRes.data?.success));
        setPublicStats(statsRes.data?.stats || null);
      } catch {
        if (!active) return;
        setApiHealthy(false);
      }
    };
    fetchPlatformData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResetCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resetCooldown]);

  useEffect(() => {
    if (!authModalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setAuthModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen]);

  const openAuthModal = (initialMode = "login") => {
    setMode(initialMode);
    setError("");
    setMessage("");
    setMobileMenuOpen(false);
    setAuthModalOpen(true);
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setMessage("");
  };

  const openForgotPassword = () => {
    setError("");
    setMessage("");
    setForgotStep("request");
    setResetToken("");
    forgotVerifyForm.reset({ otpCode: "" });
    resetPasswordForm.reset({ newPassword: "", confirmPassword: "" });
    setMode("forgot");
  };

  const handleLogin = async (values) => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("login");
      await login(values);
    } catch (err) {
      setError(getErrorMessage(err, "Login failed"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleRegister = async (values) => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("register");

      const payload = {
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        role: values.role,
        ...(values.address ? { address: values.address } : {})
      };

      const data = await register(payload);
      const normalizedEmail = data.email || String(values.email || "").trim().toLowerCase();

      setPendingEmail(normalizedEmail);
      verifyForm.reset({ email: normalizedEmail, otpCode: "" });
      setResendCooldown(data.resendCooldownSeconds || 60);
      setMessage(data.message);
      setMode("verify");
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleVerify = async (values) => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("verify");

      const { data } = await api.post("/auth/verify-otp", {
        email: String(values.email || pendingEmail).trim().toLowerCase(),
        otpCode: String(values.otpCode || "").trim()
      });

      const verifiedEmail = String(values.email || pendingEmail).trim().toLowerCase();
      loginForm.reset({
        identifier: verifiedEmail,
        password: "",
        role: "citizen"
      });
      setPendingEmail("");
      setResendCooldown(0);
      verifyForm.reset({ email: "", otpCode: "" });
      registerForm.reset({ role: "citizen" });
      setMessage(data.message || "Email verified and account created successfully. You can now sign in.");
      setMode("login");
    } catch (err) {
      setError(getErrorMessage(err, "OTP verification failed"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleResendOtp = async () => {
    const targetEmail = String(verifyForm.getValues("email") || pendingEmail).trim().toLowerCase();
    if (!targetEmail) {
      setError("Please enter your registered email address first");
      return;
    }

    try {
      setError("");
      setMessage("");
      setSubmittingAction("resend");
      const { data } = await api.post("/auth/resend-otp", { email: targetEmail });
      setPendingEmail(targetEmail);
      setResendCooldown(data.resendCooldownSeconds || 60);
      setMessage(data.message || "A new verification OTP has been sent to your email.");
    } catch (err) {
      const retryAfter = err?.response?.data?.retryAfterSeconds;
      if (retryAfter) {
        setResendCooldown(retryAfter);
      }
      setError(getErrorMessage(err, "Failed to resend verification OTP"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleRequestResetOtp = async (values) => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("forgot");

      const payload =
        recoveryChannel === "sms"
          ? { channel: "sms", phone: String(values.phone || "").trim() }
          : { channel: "email", email: String(values.email || "").trim().toLowerCase() };

      const { data } = await api.post("/auth/forgot-password", payload);
      setResetTarget({
        channel: recoveryChannel,
        email: payload.email || "",
        phone: payload.phone || ""
      });
      setResetToken("");
      forgotVerifyForm.reset({ otpCode: "" });
      setResetCooldown(data.resendCooldownSeconds || 60);
      setForgotStep("verify");
      setMessage(data.message || "Password reset OTP sent");
    } catch (err) {
      const retryAfter = err?.response?.data?.retryAfterSeconds;
      if (retryAfter) {
        setResetCooldown(retryAfter);
      }
      setError(getErrorMessage(err, "Failed to send password reset OTP"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleResendResetOtp = async () => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("forgot-resend");

      const payload =
        resetTarget.channel === "sms"
          ? { channel: "sms", phone: resetTarget.phone }
          : { channel: "email", email: resetTarget.email };

      const { data } = await api.post("/auth/forgot-password", payload);
      forgotVerifyForm.reset({ otpCode: "" });
      setResetCooldown(data.resendCooldownSeconds || 60);
      setMessage(data.message || "A new password reset OTP has been sent.");
    } catch (err) {
      const retryAfter = err?.response?.data?.retryAfterSeconds;
      if (retryAfter) {
        setResetCooldown(retryAfter);
      }
      setError(getErrorMessage(err, "Failed to resend password reset OTP"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleVerifyResetOtp = async (values) => {
    try {
      setError("");
      setMessage("");
      setSubmittingAction("forgot-verify");

      const payload = {
        channel: resetTarget.channel,
        ...(resetTarget.channel === "sms"
          ? { phone: resetTarget.phone }
          : { email: resetTarget.email }),
        otpCode: String(values.otpCode || "").trim()
      };

      const { data } = await api.post("/auth/verify-reset-otp", payload);
      setResetToken(data.resetToken);
      resetPasswordForm.reset({ newPassword: "", confirmPassword: "" });
      setForgotStep("reset");
      setMessage(data.message || "OTP verified. Please enter your new password.");
    } catch (err) {
      setError(getErrorMessage(err, "Reset OTP verification failed"));
    } finally {
      setSubmittingAction("");
    }
  };

  const handleResetPassword = async (values) => {
    if (values.newPassword !== values.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    try {
      setError("");
      setMessage("");
      setSubmittingAction("reset");

      const payload = {
        channel: resetTarget.channel,
        ...(resetTarget.channel === "sms"
          ? { phone: resetTarget.phone }
          : { email: resetTarget.email }),
        resetToken,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword
      };

      const { data } = await api.post("/auth/reset-password", payload);
      const identifier = resetTarget.channel === "sms" ? resetTarget.phone : resetTarget.email;

      setForgotStep("request");
      setResetToken("");
      setResetCooldown(0);
      setResetTarget({ channel: "email", email: "", phone: "" });
      forgotRequestForm.reset();
      forgotVerifyForm.reset();
      resetPasswordForm.reset();

      loginForm.reset({
        identifier,
        password: "",
        role: loginForm.getValues("role") || "citizen"
      });
      setMessage(data.message || "Password reset successfully! Please log in with your new password.");
      setMode("login");
    } catch (err) {
      setError(getErrorMessage(err, "Password reset failed"));
    } finally {
      setSubmittingAction("");
    }
  };

  const getFirstFormError = (formErrors) => {
    const first = Object.values(formErrors || {})[0];
    return first?.message || "Please complete all required fields.";
  };

  const isBusy = loading || Boolean(submittingAction);

  const statItems = [
    { label: "Complaints Registered", value: publicStats ? publicStats.complaints : "—" },
    { label: "FIRs Filed", value: publicStats ? publicStats.firs : "—" },
    { label: "Clearance Certificates", value: publicStats ? publicStats.certificates : "—" },
    { label: "Resolved Cases", value: publicStats ? publicStats.resolvedCases : "—" }
  ];

  return (
    <div className="min-h-screen bg-[#080D19] text-slate-100">
      {/* Section 1: Sticky Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080D19]/85 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <a href="#home" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow-glow">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="block font-display text-base font-bold tracking-tight text-white">OPSS</span>
              <span className="block text-[11px] font-medium text-slate-400">Online Police Service System</span>
            </div>
          </a>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex">
            <a href="#home" className="transition-colors hover:text-white">
              Home
            </a>
            <a href="#services" className="transition-colors hover:text-white">
              Services
            </a>
            <a href="#about" className="transition-colors hover:text-white">
              About
            </a>
            <a href="#contact" className="transition-colors hover:text-white">
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="rounded-xl border border-white/15 bg-[#0F1629] px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:border-blue-500/50 hover:text-white"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => openAuthModal("register")}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500"
            >
              Register
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-xl border border-white/10 bg-[#0F1629] p-2 text-slate-200 md:hidden"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen ? (
          <div className="border-t border-white/10 bg-[#0B1120] px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-3 text-sm font-medium text-slate-300">
              <a href="#home" onClick={() => setMobileMenuOpen(false)} className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-white">
                Home
              </a>
              <a href="#services" onClick={() => setMobileMenuOpen(false)} className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-white">
                Services
              </a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)} className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-white">
                About
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-white">
                Contact
              </a>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="rounded-xl border border-white/15 bg-[#0F1629] py-2.5 text-center font-semibold text-white"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal("register")}
                  className="rounded-xl bg-blue-600 py-2.5 text-center font-semibold text-white"
                >
                  Register
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      {/* Section 2: Hero */}
      <section id="home" className="relative overflow-hidden border-b border-white/10">
        <div className="dark-grid-pattern pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-blue-600/15 blur-[130px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-blue-300">
                <span className={`h-2 w-2 rounded-full ${apiHealthy === false ? "bg-amber-400" : "bg-emerald-400"}`} />
                {apiHealthy === false ? "Digital Public Safety Portal" : "Live Digital Public Safety Infrastructure"}
              </div>

              <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Transparent Digital Policing & Citizen Services.
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                The Online Police Service System (OPSS) connects citizens, investigating officers, and station administrators on a single secure platform for complaints, FIRs, clearance certificates, and emergency dispatch.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => openAuthModal("register")}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-glow transition-all hover:bg-blue-500"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#services"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0F1629] px-6 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:border-blue-500/40 hover:text-white"
                >
                  Explore Services
                </a>
              </div>
            </div>

            {/* Dark Public Safety Command Visual Card */}
            <div className="rounded-3xl border border-white/10 bg-[#0F1629]/90 p-6 shadow-panel backdrop-blur-md sm:p-8">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <Activity className="h-4 w-4 text-blue-400" />
                  <span className="text-xs font-semibold uppercase tracking-widest text-slate-300">
                    OPSS Operational Architecture
                  </span>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                  {apiHealthy ? "API Online" : "Secure Portal"}
                </span>
              </div>

              <div className="mt-6 space-y-4">
                {[
                  {
                    title: "Citizen Self-Service Portal",
                    meta: "File complaints, FIRs, PCC & Lost/Found",
                    icon: FilePlus2
                  },
                  {
                    title: "Officer Investigation Desk",
                    meta: "Assigned case queue, field notes & citizen alerts",
                    icon: Shield
                  },
                  {
                    title: "Administrative Command",
                    meta: "Officer dispatch, analytics & PDF issuance",
                    icon: ShieldCheck
                  }
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-4 rounded-2xl border border-white/10 bg-[#0B1120] p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">{item.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{item.meta}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Services */}
      <section id="services" className="border-b border-white/10 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Digital Police Services</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Comprehensive public safety workflows
            </h2>
            <p className="mt-3 text-base text-slate-400">
              Every essential citizen and law enforcement service unified with transparent tracking and role-based security.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => {
              const Icon = service.icon;
              return (
                <div
                  key={service.title}
                  className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0F1629] p-6 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-blue-500/40 hover:shadow-glow"
                >
                  <div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 ring-1 ring-blue-400/20">
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-white">{service.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{service.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors group-hover:text-blue-300"
                  >
                    Access service <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: How It Works */}
      <section id="how-it-works" className="border-b border-white/10 bg-[#0B1120]/70 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Simple Workflow</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              How OPSS Works
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-base text-slate-400">
              Three verified steps from registration to case resolution.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-white/10 bg-[#0F1629] p-7 shadow-card"
              >
                <span className="inline-flex rounded-lg bg-blue-500/15 px-3 py-1 font-mono text-xs font-bold text-blue-400 ring-1 ring-blue-400/20">
                  STEP {step.num}
                </span>
                <h3 className="mt-5 text-lg font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Platform Statistics (Real API data only) */}
      <section id="stats" className="border-b border-white/10 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Live Platform Metrics</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Real-Time Service Activity
              </h2>
            </div>
            <p className="text-sm text-slate-400">Live aggregate counts directly from the OPSS database</p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {statItems.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-white/10 bg-[#0F1629] p-6 shadow-card"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{stat.label}</p>
                <p className="mt-3 text-4xl font-bold tabular-nums text-white">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6: About the Platform */}
      <section id="about" className="border-b border-white/10 bg-[#0B1120]/70 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">About OPSS</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Built for accountability, speed, and security.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                OPSS eliminates manual station queues and paper-based tracking by digitizing citizen intake, officer case assignments, evidence uploads, and clearance certificate issuance inside an auditable platform.
              </p>
              <p className="mt-4 text-base leading-relaxed text-slate-400">
                Every new account undergoes real Gmail SMTP OTP verification prior to activation, and all role portals enforce strict JWT-authenticated access controls.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { title: "Email OTP Security", desc: "Cryptographic 6-digit OTPs with 5-minute expiry and attempt lockouts." },
                { title: "Role-Based Access", desc: "Isolated Citizen, Police Officer, and Administrator workflows." },
                { title: "Digital Evidence", desc: "Attach supporting photos, PDFs, or videos directly to complaints & FIRs." },
                { title: "Instant PDF Certificates", desc: "Automated Police Clearance Certificate PDF generation upon approval." }
              ].map((benefit) => (
                <div key={benefit.title} className="rounded-2xl border border-white/10 bg-[#0F1629] p-5">
                  <CheckCircle2 className="h-5 w-5 text-blue-400" />
                  <h3 className="mt-3 text-sm font-semibold text-white">{benefit.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{benefit.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 7: Footer */}
      <footer id="contact" className="bg-[#060A14] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
                  <ShieldCheck className="h-5 w-5 text-white" />
                </div>
                <span className="font-display text-base font-bold text-white">Online Police Service System</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Unified digital policing services for citizens, officers, and command administrators.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-6 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Navigation</p>
                <ul className="mt-3 space-y-2 text-slate-300">
                  <li><a href="#home" className="hover:text-white">Home</a></li>
                  <li><a href="#services" className="hover:text-white">Services</a></li>
                  <li><a href="#about" className="hover:text-white">About</a></li>
                  <li>
                    <button type="button" onClick={() => openAuthModal("login")} className="hover:text-white">
                      Portal Login
                    </button>
                  </li>
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Services</p>
                <ul className="mt-3 space-y-2 text-slate-300">
                  <li><a href="#services" className="hover:text-white">Complaints</a></li>
                  <li><a href="#services" className="hover:text-white">FIR Registry</a></li>
                  <li><a href="#services" className="hover:text-white">Clearance PDF</a></li>
                  <li><a href="#services" className="hover:text-white">Lost & Found</a></li>
                </ul>
              </div>
            </div>

            <div className="text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Contact & Support</p>
              <div className="mt-3 space-y-2 text-slate-300">
                <p>Portal Helpdesk: support@opss.local</p>
                <p>Service Availability: 24/7 Digital Intake</p>
                <p className="text-xs text-slate-500">
                  For immediate life-threatening emergencies, contact local emergency dispatch alongside submitting an SOS ticket.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} Online Police Service System (OPSS). All rights reserved.
          </div>
        </div>
      </footer>

      {/* Dark-Themed Authentication Modal */}
      {authModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070F]/85 p-4 backdrop-blur-md animate-fade-slide"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuthModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#0F1629] p-6 text-slate-100 shadow-panel sm:p-8">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
                  <ShieldCheck className="h-5 w-5 text-white" />
                </div>
                <span className="font-display text-sm font-bold text-white">OPSS Secure Access</span>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close authentication modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Initial Authentication Tabs: Login and Register only */}
            <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-[#0B1120] p-1.5">
              {["login", "register"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => switchMode(tab)}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                    mode === tab
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab === "login" ? "Login" : "Register"}
                </button>
              ))}
            </div>

            {message ? (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 p-3.5 text-sm text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{message}</span>
              </div>
            ) : null}

            {error ? (
              <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/15 p-3.5 text-sm font-medium text-rose-300">
                {error}
              </div>
            ) : null}

            {mode === "login" && (
              <form
                key="login-form"
                className="space-y-4"
                onSubmit={loginForm.handleSubmit(handleLogin, (formErrors) =>
                  setError(getFirstFormError(formErrors))
                )}
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Email or Phone
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      className={inputClass}
                      autoComplete="username"
                      placeholder="Enter your email or mobile number"
                      {...loginForm.register("identifier", { required: "Email or phone is required" })}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      className={`${inputClass} pr-10`}
                      type={showLoginPass ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      {...loginForm.register("password", { required: "Password is required" })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      aria-label={showLoginPass ? "Hide password" : "Show password"}
                    >
                      {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Portal Role
                  </label>
                  <div className="relative">
                    <Shield className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <select className={inputClass} {...loginForm.register("role")}>
                      {roles.map((role) => (
                        <option key={role.value} value={role.value}>
                          {role.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500 disabled:opacity-60"
                  disabled={isBusy}
                >
                  {submittingAction === "login" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submittingAction === "login" ? "Signing in..." : "Sign in"}
                </button>
              </form>
            )}

            {mode === "register" && (
              <form
                key="register-form"
                className="space-y-4"
                onSubmit={registerForm.handleSubmit(handleRegister, (formErrors) =>
                  setError(getFirstFormError(formErrors))
                )}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={inputClass}
                        autoComplete="name"
                        placeholder="Full legal name"
                        {...registerForm.register("fullName", { required: "Full name is required" })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={inputClass}
                        type="email"
                        autoComplete="email"
                        placeholder="name@example.com"
                        {...registerForm.register("email", { required: "Valid email address is required" })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Mobile Number
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={inputClass}
                        autoComplete="tel"
                        placeholder="10-digit mobile"
                        {...registerForm.register("phone", { required: "Phone number is required" })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={`${inputClass} pr-10`}
                        type={showRegisterPass ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Min 8 characters"
                        {...registerForm.register("password", {
                          required: "Password is required",
                          minLength: { value: 8, message: "Password must be at least 8 characters" }
                        })}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegisterPass((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        aria-label={showRegisterPass ? "Hide password" : "Show password"}
                      >
                        {showRegisterPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Account Role
                    </label>
                    <div className="relative">
                      <Shield className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <select className={inputClass} {...registerForm.register("role")}>
                        {roles.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Address (Optional)
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={inputClass}
                        placeholder="Street, city, postal code"
                        {...registerForm.register("address")}
                      />
                    </div>
                  </div>
                </div>

                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500 disabled:opacity-60"
                  disabled={isBusy}
                >
                  {submittingAction === "register" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submittingAction === "register" ? "Validating email & sending OTP..." : "Create account"}
                </button>
              </form>
            )}

            {mode === "verify" && (
              <form
                key="verify-form"
                className="space-y-4 animate-fade-slide"
                onSubmit={verifyForm.handleSubmit(handleVerify, (formErrors) =>
                  setError(getFirstFormError(formErrors))
                )}
              >
                <div>
                  <h2 className="text-xl font-bold text-white">Email Verification</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Enter the 6-digit verification code sent to{" "}
                    <span className="font-semibold text-white">{pendingEmail || "your registered email"}</span>. The OTP expires in 5 minutes.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Registered Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      className={`${inputClass} opacity-80`}
                      type="email"
                      autoComplete="email"
                      readOnly={Boolean(pendingEmail)}
                      placeholder="Registered email"
                      {...verifyForm.register("email", { required: "Registered email is required" })}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    6-Digit Verification OTP
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      className={`${inputClass} font-mono text-base tracking-[0.35em]`}
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      {...verifyForm.register("otpCode", {
                        required: "6-digit OTP is required",
                        pattern: { value: /^\d{6}$/, message: "OTP must be a 6-digit number" }
                      })}
                    />
                  </div>
                </div>

                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500 disabled:opacity-60"
                  disabled={isBusy}
                  type="submit"
                >
                  {submittingAction === "verify" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submittingAction === "verify" ? "Verifying OTP..." : "Verify OTP"}
                </button>

                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0B1120] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-60"
                  disabled={isBusy || resendCooldown > 0}
                  onClick={handleResendOtp}
                  type="button"
                >
                  {submittingAction === "resend" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submittingAction === "resend"
                    ? "Resending OTP..."
                    : resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : "Resend OTP"}
                </button>

                <button
                  className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-medium text-slate-400 hover:text-white hover:underline"
                  onClick={() => switchMode("login")}
                  type="button"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Login
                </button>
              </form>
            )}

            {mode === "forgot" && (
              <div key="forgot-form" className="space-y-4 animate-fade-slide">
                {forgotStep === "request" && (
                  <form
                    key="forgot-request-form"
                    className="space-y-4"
                    onSubmit={forgotRequestForm.handleSubmit(handleRequestResetOtp, (formErrors) =>
                      setError(getFirstFormError(formErrors))
                    )}
                  >
                    <div>
                      <h2 className="text-xl font-bold text-white">Forgot Password</h2>
                      <p className="mt-1 text-sm text-slate-400">
                        Choose a verification channel to receive a 6-digit password reset OTP.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryChannel("email");
                          setError("");
                        }}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all ${
                          recoveryChannel === "email"
                            ? "border-blue-500 bg-blue-500/20 text-blue-300"
                            : "border-white/15 bg-[#0B1120] text-slate-400 hover:text-white"
                        }`}
                      >
                        <Mail className="h-4 w-4" />
                        Email OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryChannel("sms");
                          setError("");
                        }}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all ${
                          recoveryChannel === "sms"
                            ? "border-blue-500 bg-blue-500/20 text-blue-300"
                            : "border-white/15 bg-[#0B1120] text-slate-400 hover:text-white"
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                        Mobile OTP
                      </button>
                    </div>

                    {recoveryChannel === "email" ? (
                      <div key="recovery-email-wrap" className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          key="recovery-email-input"
                          className={inputClass}
                          type="email"
                          autoComplete="email"
                          placeholder="Registered email address"
                          {...forgotRequestForm.register("email", {
                            required: recoveryChannel === "email" ? "Registered email address is required" : false
                          })}
                        />
                      </div>
                    ) : (
                      <div key="recovery-phone-wrap" className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          key="recovery-phone-input"
                          className={inputClass}
                          type="tel"
                          autoComplete="tel"
                          placeholder="Registered mobile number"
                          {...forgotRequestForm.register("phone", {
                            required: recoveryChannel === "sms" ? "Registered mobile number is required" : false
                          })}
                        />
                      </div>
                    )}

                    <button
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500 disabled:opacity-60"
                      disabled={isBusy}
                    >
                      {submittingAction === "forgot" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {submittingAction === "forgot" ? "Sending OTP..." : "Send OTP"}
                    </button>

                    <button
                      className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-medium text-slate-400 hover:text-white hover:underline"
                      onClick={() => switchMode("login")}
                      type="button"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to Login
                    </button>
                  </form>
                )}

                {forgotStep === "verify" && (
                  <form
                    key="forgot-verify-form"
                    className="space-y-4"
                    onSubmit={forgotVerifyForm.handleSubmit(handleVerifyResetOtp, (formErrors) =>
                      setError(getFirstFormError(formErrors))
                    )}
                  >
                    <div>
                      <h2 className="text-xl font-bold text-white">Verify Reset OTP</h2>
                      <p className="mt-1 text-sm text-slate-400">
                        Enter the 6-digit reset code sent to{" "}
                        <span className="font-semibold text-white">
                          {resetTarget.channel === "sms" ? resetTarget.phone : resetTarget.email}
                        </span>
                        . Valid for 5 minutes.
                      </p>
                    </div>

                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={`${inputClass} font-mono text-base tracking-[0.35em]`}
                        maxLength={6}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="000000"
                        {...forgotVerifyForm.register("otpCode", {
                          required: "6-digit reset OTP is required",
                          pattern: { value: /^\d{6}$/, message: "Reset OTP must be a 6-digit number" }
                        })}
                      />
                    </div>

                    <button
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                      disabled={isBusy}
                      type="submit"
                    >
                      {submittingAction === "forgot-verify" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {submittingAction === "forgot-verify" ? "Verifying OTP..." : "Verify OTP"}
                    </button>

                    <button
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0B1120] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-60"
                      disabled={isBusy || resetCooldown > 0}
                      onClick={handleResendResetOtp}
                      type="button"
                    >
                      {submittingAction === "forgot-resend" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {submittingAction === "forgot-resend"
                        ? "Resending OTP..."
                        : resetCooldown > 0
                        ? `Resend OTP in ${resetCooldown}s`
                        : "Resend OTP"}
                    </button>

                    <button
                      className="w-full text-center text-sm font-medium text-slate-400 hover:text-white hover:underline"
                      onClick={() => {
                        setForgotStep("request");
                        setError("");
                        setMessage("");
                      }}
                      type="button"
                    >
                      Change recovery method
                    </button>
                  </form>
                )}

                {forgotStep === "reset" && (
                  <form
                    key="forgot-reset-form"
                    className="space-y-4"
                    onSubmit={resetPasswordForm.handleSubmit(handleResetPassword, (formErrors) =>
                      setError(getFirstFormError(formErrors))
                    )}
                  >
                    <div>
                      <h2 className="text-xl font-bold text-white">Set New Password</h2>
                      <p className="mt-1 text-sm text-slate-400">
                        OTP verified for{" "}
                        <span className="font-semibold text-white">
                          {resetTarget.channel === "sms" ? resetTarget.phone : resetTarget.email}
                        </span>
                        . Choose a strong password (minimum 8 characters).
                      </p>
                    </div>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={`${inputClass} pr-10`}
                        type={showResetPass ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="New Password (min 8 chars)"
                        {...resetPasswordForm.register("newPassword", {
                          required: "New password is required",
                          minLength: { value: 8, message: "Password must be at least 8 characters" }
                        })}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPass((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        aria-label={showResetPass ? "Hide password" : "Show password"}
                      >
                        {showResetPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        className={inputClass}
                        type={showResetPass ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Confirm New Password"
                        {...resetPasswordForm.register("confirmPassword", {
                          required: "Please confirm your new password",
                          validate: (val) =>
                            val === resetPasswordForm.getValues("newPassword") || "Passwords do not match"
                        })}
                      />
                    </div>

                    <button
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-glow transition-colors hover:bg-blue-500 disabled:opacity-60"
                      disabled={isBusy}
                    >
                      {submittingAction === "reset" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {submittingAction === "reset" ? "Resetting password..." : "Reset Password"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AuthPage;
