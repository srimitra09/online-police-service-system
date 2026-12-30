const PLACEHOLDER_VALUES = new Set([
  "your_twilio_account_sid",
  "your_twilio_auth_token",
  "+1234567890",
  ""
]);

const normalizePhoneForSms = (phone) => {
  const cleaned = String(phone || "").trim().replace(/[\s()-]/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("+")) return cleaned;

  const defaultCountryCode = (process.env.SMS_DEFAULT_COUNTRY_CODE || "").trim();
  if (defaultCountryCode) {
    const digits = cleaned.replace(/^0+/, "");
    return `${defaultCountryCode}${digits}`;
  }

  return cleaned;
};

export const getSmsConfig = () => {
  const provider = String(process.env.SMS_PROVIDER || "mock").trim().toLowerCase();

  if (provider !== "twilio") {
    const err = new Error(
      "Mobile SMS OTP is not enabled. Configure SMS_PROVIDER=twilio with valid Twilio credentials in server/.env."
    );
    err.statusCode = 503;
    throw err;
  }

  const accountSid = String(process.env.TWILIO_ACCOUNT_SID || "").trim();
  const authToken = String(process.env.TWILIO_AUTH_TOKEN || "").trim();
  const fromNumber = String(process.env.TWILIO_PHONE_NUMBER || "").trim();

  if (
    !accountSid ||
    !authToken ||
    !fromNumber ||
    PLACEHOLDER_VALUES.has(accountSid) ||
    PLACEHOLDER_VALUES.has(authToken) ||
    PLACEHOLDER_VALUES.has(fromNumber)
  ) {
    const err = new Error(
      "Twilio SMS credentials are not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in server/.env."
    );
    err.statusCode = 503;
    throw err;
  }

  return { provider, accountSid, authToken, fromNumber };
};

export const sendSms = async ({ phone, message }) => {
  const { accountSid, authToken, fromNumber } = getSmsConfig();
  const to = normalizePhoneForSms(phone);

  if (!to) {
    const err = new Error("A valid mobile number is required for SMS delivery");
    err.statusCode = 400;
    throw err;
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
  const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const body = new URLSearchParams({
    To: to,
    From: fromNumber,
    Body: message
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString(),
      signal: controller.signal
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      console.error("[SMS ERROR]", {
        provider: "twilio",
        status: response.status,
        code: payload.code || null
      });
      const err = new Error(
        payload.message || "Failed to deliver SMS verification code. Please check the mobile number or try Email OTP."
      );
      err.statusCode = 502;
      throw err;
    }

    const result = await response.json();
    return { success: true, sid: result.sid, status: result.status };
  } catch (err) {
    if (err.statusCode) throw err;
    console.error("[SMS ERROR]", { provider: "twilio", message: err.name === "AbortError" ? "Timeout" : err.message });
    const deliveryErr = new Error("SMS provider connection failed. Please try again later or use Email OTP.");
    deliveryErr.statusCode = 502;
    throw deliveryErr;
  } finally {
    clearTimeout(timeout);
  }
};

export const sendResetOtpSms = async ({ phone, otpCode }) => {
  const message = `OPSS Password Reset OTP: ${otpCode}. Valid for 5 minutes. Never share this code with anyone.`;
  return sendSms({ phone, message });
};
