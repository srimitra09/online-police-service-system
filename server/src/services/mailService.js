import nodemailer from "nodemailer";

const PLACEHOLDER_VALUES = new Set([
  "your_gmail_address",
  "your_gmail_app_password",
  "your_actual_gmail@gmail.com",
  "your-actual-gmail@gmail.com",
  ""
]);

const maskEmail = (email) => {
  if (!email || !email.includes("@")) return "(not set)";
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
};

const normalizeAppPassword = (rawPass, host) => {
  const trimmed = String(rawPass || "").trim();
  // Google displays 16-character App Passwords in 4-character space-separated groups; strip internal whitespace for Gmail SMTP.
  if (host && host.toLowerCase().includes("gmail.com")) {
    return trimmed.replace(/\s+/g, "");
  }
  return trimmed;
};

export const getSmtpDiagnosticsSnapshot = () => {
  const host = process.env.SMTP_HOST?.trim() || "";
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = normalizeAppPassword(process.env.SMTP_PASS, host);
  const from = (process.env.SMTP_FROM || process.env.EMAIL_FROM || user || "").trim();

  const userIsPlaceholder = PLACEHOLDER_VALUES.has(user.toLowerCase());
  const passIsPlaceholder = PLACEHOLDER_VALUES.has(pass.toLowerCase());
  const fromIsPlaceholder = PLACEHOLDER_VALUES.has(from.toLowerCase());

  return {
    host,
    port,
    secure,
    userConfigured: Boolean(user) && !userIsPlaceholder,
    userMasked: userIsPlaceholder ? "(placeholder)" : maskEmail(user),
    userIsPlaceholder,
    passConfigured: Boolean(pass) && !passIsPlaceholder,
    passLength: passIsPlaceholder ? 0 : pass.length,
    passIsPlaceholder,
    fromConfigured: Boolean(from) && !fromIsPlaceholder,
    fromIsPlaceholder,
    isGmailHost: host.toLowerCase().includes("gmail.com")
  };
};

export const getSmtpConfig = () => {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER?.trim();
  const pass = normalizeAppPassword(process.env.SMTP_PASS, host);
  const from = (process.env.SMTP_FROM || process.env.EMAIL_FROM || user || "").trim();

  if (
    !host ||
    !user ||
    !pass ||
    !from ||
    Number.isNaN(port) ||
    PLACEHOLDER_VALUES.has(user.toLowerCase()) ||
    PLACEHOLDER_VALUES.has(pass.toLowerCase()) ||
    PLACEHOLDER_VALUES.has(from.toLowerCase())
  ) {
    const err = new Error(
      "Email delivery is not configured. Replace placeholder SMTP values in server/.env with a valid Gmail address and 16-character Gmail App Password."
    );
    err.statusCode = 500;
    err.category = "CONFIG_MISSING_OR_PLACEHOLDER";
    throw err;
  }

  return { host, port, secure, user, pass, from };
};

const createTransporter = () => {
  const config = getSmtpConfig();
  return {
    config,
    from: config.from,
    transporter: nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      requireTLS: config.port === 587 && !config.secure,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: config.user,
        pass: config.pass
      }
    })
  };
};

const categorizeSmtpError = (err) => {
  if (err.category) return err.category;
  if (err.code === "EAUTH" || err.responseCode === 535) return "AUTH_FAILED";
  if (err.code === "ETIMEDOUT" || err.code === "ESOCKET") return "CONNECTION_TIMEOUT";
  if (err.code === "ECONNECTION" || err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
    return "CONNECTION_FAILED";
  }
  return "SMTP_DELIVERY_ERROR";
};

export const verifySmtpConnection = async () => {
  const snapshot = getSmtpDiagnosticsSnapshot();
  try {
    const { transporter } = createTransporter();
    await transporter.verify();
    return {
      ok: true,
      snapshot,
      connectionSuccess: true,
      authSuccess: true,
      category: "OK"
    };
  } catch (err) {
    const category = categorizeSmtpError(err);
    const connectionSuccess = category !== "CONFIG_MISSING_OR_PLACEHOLDER" && category !== "CONNECTION_FAILED" && category !== "CONNECTION_TIMEOUT";
    return {
      ok: false,
      snapshot,
      connectionSuccess,
      authSuccess: false,
      category,
      errorCode: err.code || null,
      command: err.command || null,
      responseCode: err.responseCode || null,
      message: err.message
    };
  }
};

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const sendEmail = async ({ to, subject, text, html }) => {
  const { transporter, from } = createTransporter();

  try {
    return await transporter.sendMail({
      from: `"Online Police Service System (OPSS)" <${from}>`,
      to,
      subject,
      text,
      html
    });
  } catch (err) {
    const category = categorizeSmtpError(err);
    const snapshot = getSmtpDiagnosticsSnapshot();
    console.error("[SMTP ERROR]", {
      category,
      code: err.code || null,
      command: err.command || null,
      responseCode: err.responseCode || null,
      host: snapshot.host,
      port: snapshot.port,
      userConfigured: snapshot.userConfigured,
      passConfigured: snapshot.passConfigured
    });

    if (category === "AUTH_FAILED") {
      const authErr = new Error("Gmail SMTP authentication failed. Verify SMTP_USER and your Gmail App Password.");
      authErr.statusCode = 502;
      throw authErr;
    }

    const deliveryErr = new Error("Failed to deliver email via SMTP. Please try again later.");
    deliveryErr.statusCode = 502;
    throw deliveryErr;
  }
};

export const sendOtpEmail = async ({ to, fullName, otpCode, purpose = "register" }) => {
  const isReset = purpose === "reset";
  const subject = isReset
    ? "OPSS Password Reset Verification Code"
    : "Verify Your Email - Online Police Service System (OPSS)";
  const actionText = isReset
    ? "We received a request to reset the password for your OPSS account."
    : "Thank you for registering with the Online Police Service System (OPSS). Use the verification code below to complete your account creation.";

  const safeName = escapeHtml(fullName || "Citizen");
  const safeOtp = escapeHtml(otpCode);

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background-color: #f8fafc; padding: 24px;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; border-radius: 14px 14px 0 0; text-align: center;">
        <p style="margin: 0; font-size: 12px; letter-spacing: 2px; text-transform: uppercase; color: #94a3b8;">Secure Public Service Portal</p>
        <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 600;">Online Police Service System</h1>
      </div>
      <div style="background-color: #ffffff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; color: #0f172a;">
        <p style="margin: 0 0 14px; font-size: 15px;">Hello ${safeName},</p>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #334155;">${actionText}</p>
        <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
          <p style="margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #1d4ed8; font-weight: 600;">One-Time Verification Code</p>
          <p style="margin: 0; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #172554;">${safeOtp}</p>
        </div>
        <p style="margin: 0 0 16px; font-size: 13px; color: #475569;">
          This code will expire in <strong>5 minutes</strong> and can only be used once.
        </p>
        <div style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 12px 14px; font-size: 13px; color: #9f1239;">
          <strong>Security Warning:</strong> Never share this OTP with anyone. OPSS staff or police officers will never ask you for your verification code.
        </div>
        <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
          If you did not request this verification code, please ignore this email.
        </p>
      </div>
    </div>
  `;

  const text = `${actionText}\n\nYour verification OTP is: ${otpCode}\nThis code expires in 5 minutes and can only be used once.\n\nSecurity Warning: Never share this OTP with anyone.`;

  return sendEmail({ to, subject, text, html });
};
