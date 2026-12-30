import crypto from "node:crypto";
import { normalizeEmail } from "../utils/emailValidation.js";

export const OTP_EXPIRY_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

const getOtpSecret = () => process.env.OTP_SECRET || process.env.JWT_SECRET || "opss-otp-secret";

export const createOtp = () => String(crypto.randomInt(100000, 1000000));

export const hashOtp = (otp, email, purpose = "register") => {
  const normalizedEmail = normalizeEmail(email);
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${purpose}:${normalizedEmail}:${String(otp || "").trim()}`)
    .digest("hex");
};

export const verifyOtpHash = (otp, email, expectedHash, purpose = "register") => {
  if (!otp || !expectedHash) return false;
  const actualHash = hashOtp(otp, email, purpose);
  const actualBuf = Buffer.from(actualHash, "utf8");
  const expectedBuf = Buffer.from(String(expectedHash), "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

export const createResetToken = () => crypto.randomBytes(32).toString("hex");

export const hashResetToken = (token, email) =>
  crypto
    .createHmac("sha256", getOtpSecret())
    .update(`reset-token:${normalizeEmail(email)}:${String(token || "").trim()}`)
    .digest("hex");

export const verifyResetTokenHash = (token, email, expectedHash) => {
  if (!token || !expectedHash) return false;
  const actualHash = hashResetToken(token, email);
  const actualBuf = Buffer.from(actualHash, "utf8");
  const expectedBuf = Buffer.from(String(expectedHash), "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
};
