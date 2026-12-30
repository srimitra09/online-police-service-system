import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import generateToken from "../utils/generateToken.js";
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  createOtp,
  createResetToken,
  hashOtp,
  hashResetToken,
  verifyOtpHash,
  verifyResetTokenHash
} from "../services/otpService.js";
import { sendOtpEmail } from "../services/mailService.js";
import { sendResetOtpSms } from "../services/smsService.js";
import { serializeUser } from "../utils/serialize.js";
import { normalizeEmail, validateRegistrationEmail } from "../utils/emailValidation.js";

const getCooldownRemainingSeconds = (sentAt) => {
  if (!sentAt) return 0;
  const elapsed = Date.now() - new Date(sentAt).getTime();
  if (elapsed >= OTP_RESEND_COOLDOWN_MS) return 0;
  return Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
};

export const registerUser = async (req, res) => {
  const {
    fullName,
    email: rawEmail,
    phone: rawPhone,
    password,
    role,
    address
  } = req.body;

  const email = await validateRegistrationEmail(rawEmail);
  const phone = String(rawPhone || "").trim();

  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { phone }]
    }
  });

  if (existingUser) {
    res.status(409);
    throw new Error(
      existingUser.email === email ? "Email is already registered" : "Phone number is already registered"
    );
  }

  // Remove expired pending records using this phone for a different email so abandoned attempts do not block phones forever
  await prisma.pendingRegistration.deleteMany({
    where: {
      phone,
      email: { not: email },
      otpExpiresAt: { lt: new Date() }
    }
  });

  const conflictingPhonePending = await prisma.pendingRegistration.findFirst({
    where: {
      phone,
      email: { not: email }
    }
  });

  if (conflictingPhonePending) {
    res.status(409);
    throw new Error("Phone number already has a pending verification");
  }

  const existingPending = await prisma.pendingRegistration.findUnique({ where: { email } });
  if (existingPending) {
    const retryAfterSeconds = getCooldownRemainingSeconds(existingPending.otpSentAt);
    if (retryAfterSeconds > 0) {
      return res.status(429).json({
        success: false,
        message: `A verification OTP was already sent. Please wait ${retryAfterSeconds} seconds before requesting another.`,
        retryAfterSeconds
      });
    }
  }

  const otpCode = createOtp();
  const otpHash = hashOtp(otpCode, email, "register");
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  const otpSentAt = new Date();
  const passwordHash = await bcrypt.hash(password, 10);

  const pendingPayload = {
    fullName: String(fullName).trim(),
    email,
    phone,
    passwordHash,
    role,
    address: address ? String(address).trim() : null,
    otpHash,
    otpExpiresAt,
    otpSentAt,
    attempts: 0
  };

  let savedPending;
  try {
    if (existingPending) {
      savedPending = await prisma.pendingRegistration.update({
        where: { id: existingPending.id },
        data: pendingPayload
      });
    } else {
      savedPending = await prisma.pendingRegistration.create({
        data: pendingPayload
      });
    }
  } catch (err) {
    if (err.code === "P2002") {
      res.status(409);
      throw new Error("A registration request is already in progress for this email or phone");
    }
    throw err;
  }

  try {
    await sendOtpEmail({
      to: email,
      fullName: savedPending.fullName,
      otpCode,
      purpose: "register"
    });
  } catch (mailError) {
    if (existingPending) {
      await prisma.pendingRegistration.update({
        where: { id: existingPending.id },
        data: {
          fullName: existingPending.fullName,
          phone: existingPending.phone,
          passwordHash: existingPending.passwordHash,
          role: existingPending.role,
          address: existingPending.address,
          otpHash: existingPending.otpHash,
          otpExpiresAt: existingPending.otpExpiresAt,
          otpSentAt: existingPending.otpSentAt,
          attempts: existingPending.attempts
        }
      });
    } else {
      await prisma.pendingRegistration.deleteMany({
        where: { id: savedPending.id, otpHash }
      });
    }

    const deliveryErr = new Error(
      mailError.statusCode === 500 || mailError.statusCode === 502
        ? mailError.message
        : "Failed to send verification email. Please verify your email address and try again."
    );
    deliveryErr.statusCode = mailError.statusCode === 500 ? 500 : 502;
    throw deliveryErr;
  }

  res.status(201).json({
    success: true,
    message: "Verification OTP sent to your email. Please verify within 5 minutes to complete registration.",
    email,
    resendCooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000)
  });
};

export const verifyOtp = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const otpCode = String(req.body.otpCode || "").trim();

  const pending = await prisma.pendingRegistration.findUnique({ where: { email } });

  if (!pending) {
    const verifiedUser = await prisma.user.findUnique({ where: { email } });
    if (verifiedUser) {
      res.status(400);
      throw new Error("Account is already verified. Please sign in.");
    }
    res.status(404);
    throw new Error("No pending registration found for this email. Please register first.");
  }

  if (pending.attempts >= OTP_MAX_ATTEMPTS) {
    res.status(429);
    throw new Error("Maximum OTP verification attempts exceeded. Please request a new OTP.");
  }

  if (pending.otpExpiresAt < new Date()) {
    res.status(400);
    throw new Error("OTP has expired. Please request a new OTP.");
  }

  const isMatch = verifyOtpHash(otpCode, email, pending.otpHash, "register");
  if (!isMatch) {
    const updated = await prisma.pendingRegistration.update({
      where: { id: pending.id },
      data: { attempts: { increment: 1 } }
    });

    if (updated.attempts >= OTP_MAX_ATTEMPTS) {
      res.status(429);
      throw new Error("Maximum OTP verification attempts exceeded. Please request a new OTP.");
    }

    const remaining = OTP_MAX_ATTEMPTS - updated.attempts;
    res.status(400);
    throw new Error(`Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`);
  }

  let createdUser;
  try {
    createdUser = await prisma.$transaction(async (tx) => {
      const deleted = await tx.pendingRegistration.deleteMany({
        where: { id: pending.id, otpHash: pending.otpHash }
      });

      if (deleted.count !== 1) {
        const err = new Error("OTP has already been used or superseded. Please request a new OTP.");
        err.statusCode = 409;
        throw err;
      }

      const conflict = await tx.user.findFirst({
        where: { OR: [{ email: pending.email }, { phone: pending.phone }] }
      });

      if (conflict) {
        const err = new Error("Account is already registered");
        err.statusCode = 409;
        throw err;
      }

      return tx.user.create({
        data: {
          fullName: pending.fullName,
          email: pending.email,
          phone: pending.phone,
          password: pending.passwordHash,
          role: pending.role,
          address: pending.address,
          isVerified: true,
          otpCode: null,
          otpExpiresAt: null,
          resetOtpAttempts: 0,
          resetOtpSentAt: null
        }
      });
    });
  } catch (err) {
    if (err.code === "P2002") {
      res.status(409);
      throw new Error("Account is already registered");
    }
    throw err;
  }

  res.status(200).json({
    success: true,
    message: "Email verified and account created successfully. You can now sign in.",
    user: serializeUser(createdUser)
  });
};

export const resendOtp = async (req, res) => {
  const email = normalizeEmail(req.body.email);

  const pending = await prisma.pendingRegistration.findUnique({ where: { email } });
  if (!pending) {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400);
      throw new Error("Account is already verified. Please sign in.");
    }
    res.status(404);
    throw new Error("No pending registration found for this email. Please register first.");
  }

  const retryAfterSeconds = getCooldownRemainingSeconds(pending.otpSentAt);
  if (retryAfterSeconds > 0) {
    return res.status(429).json({
      success: false,
      message: `Please wait ${retryAfterSeconds} seconds before requesting a new OTP.`,
      retryAfterSeconds
    });
  }

  const otpCode = createOtp();
  const newOtpHash = hashOtp(otpCode, email, "register");
  const newExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  const newSentAt = new Date();

  await prisma.pendingRegistration.update({
    where: { id: pending.id },
    data: {
      otpHash: newOtpHash,
      otpExpiresAt: newExpiresAt,
      otpSentAt: newSentAt,
      attempts: 0
    }
  });

  try {
    await sendOtpEmail({
      to: email,
      fullName: pending.fullName,
      otpCode,
      purpose: "register"
    });
  } catch (mailError) {
    await prisma.pendingRegistration.update({
      where: { id: pending.id },
      data: {
        otpHash: pending.otpHash,
        otpExpiresAt: pending.otpExpiresAt,
        otpSentAt: pending.otpSentAt,
        attempts: pending.attempts
      }
    });

    const deliveryErr = new Error(
      mailError.statusCode === 500
        ? mailError.message
        : "Failed to resend verification email. Please try again."
    );
    deliveryErr.statusCode = mailError.statusCode === 500 ? 500 : 502;
    throw deliveryErr;
  }

  res.json({
    success: true,
    message: "A new verification OTP has been sent to your email.",
    resendCooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000)
  });
};

export const loginUser = async (req, res) => {
  const rawIdentifier = String(req.body.identifier || "").trim();
  const normalizedEmail = normalizeEmail(rawIdentifier);
  const { password, role } = req.body;

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, { phone: rawIdentifier }]
    }
  });

  if (!user) {
    const pending = await prisma.pendingRegistration.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone: rawIdentifier }]
      }
    });

    if (pending && (await bcrypt.compare(password, pending.passwordHash))) {
      if (role && pending.role !== role) {
        res.status(403);
        throw new Error("Role mismatch");
      }
      res.status(403);
      throw new Error("Please verify your email address before logging in");
    }

    res.status(401);
    throw new Error("Invalid credentials");
  }

  if (!(await bcrypt.compare(password, user.password))) {
    res.status(401);
    throw new Error("Invalid credentials");
  }

  if (role && user.role !== role) {
    res.status(403);
    throw new Error("Role mismatch");
  }

  if (!user.isVerified) {
    res.status(403);
    throw new Error("Please verify your account before logging in");
  }

  res.json({
    success: true,
    token: generateToken(user.id, user.role),
    user: serializeUser(user)
  });
};

const findUserForReset = async ({ channel, email, phone }) => {
  if (channel === "sms") {
    const trimmedPhone = String(phone || "").trim();
    if (!trimmedPhone) return null;
    return prisma.user.findUnique({ where: { phone: trimmedPhone } });
  }
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return prisma.user.findUnique({ where: { email: normalized } });
};

export const forgotPassword = async (req, res) => {
  const channel = req.body.channel === "sms" ? "sms" : "email";
  const user = await findUserForReset({
    channel,
    email: req.body.email,
    phone: req.body.phone
  });

  if (!user) {
    res.status(404);
    throw new Error(
      channel === "sms" ? "No account found with this mobile number" : "No account found with this email address"
    );
  }

  if (!user.isVerified) {
    res.status(403);
    throw new Error("Account is not verified");
  }

  const retryAfterSeconds = getCooldownRemainingSeconds(user.resetOtpSentAt);
  if (retryAfterSeconds > 0) {
    return res.status(429).json({
      success: false,
      message: `Please wait ${retryAfterSeconds} seconds before requesting another reset OTP.`,
      retryAfterSeconds
    });
  }

  const otpCode = createOtp();
  const otpHash = hashOtp(otpCode, user.email, "reset");
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  const resetOtpSentAt = new Date();

  await prisma.user.update({
    where: { id: user.id },
    data: {
      otpCode: otpHash,
      otpExpiresAt,
      resetOtpSentAt,
      resetOtpAttempts: 0,
      resetChannel: channel,
      resetTokenHash: null,
      resetTokenExpiresAt: null
    }
  });

  try {
    if (channel === "sms") {
      await sendResetOtpSms({
        phone: user.phone,
        otpCode
      });
    } else {
      await sendOtpEmail({
        to: user.email,
        fullName: user.fullName,
        otpCode,
        purpose: "reset"
      });
    }
  } catch (deliveryError) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        otpCode: user.otpCode,
        otpExpiresAt: user.otpExpiresAt,
        resetOtpSentAt: user.resetOtpSentAt,
        resetOtpAttempts: user.resetOtpAttempts,
        resetChannel: user.resetChannel,
        resetTokenHash: user.resetTokenHash,
        resetTokenExpiresAt: user.resetTokenExpiresAt
      }
    });

    if (deliveryError.statusCode) {
      throw deliveryError;
    }
    const err = new Error(
      channel === "sms"
        ? "Failed to send password reset SMS. Please try again or use Email OTP."
        : "Failed to send password reset email. Please try again."
    );
    err.statusCode = 502;
    throw err;
  }

  res.json({
    success: true,
    channel,
    message:
      channel === "sms"
        ? "Password reset OTP sent to your registered mobile number"
        : "Password reset OTP sent to your email",
    resendCooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000)
  });
};

export const verifyResetOtp = async (req, res) => {
  const channel = req.body.channel === "sms" ? "sms" : "email";
  const otpCode = String(req.body.otpCode || "").trim();

  const user = await findUserForReset({
    channel,
    email: req.body.email,
    phone: req.body.phone
  });

  if (!user || !user.otpCode || !user.otpExpiresAt) {
    res.status(400);
    throw new Error("Invalid or expired reset OTP");
  }

  if (user.resetChannel && user.resetChannel !== channel) {
    res.status(400);
    throw new Error("Invalid or expired reset OTP for this recovery method");
  }

  if (user.resetOtpAttempts >= OTP_MAX_ATTEMPTS) {
    res.status(429);
    throw new Error("Maximum reset OTP attempts exceeded. Please request a new reset OTP.");
  }

  if (user.otpExpiresAt < new Date()) {
    res.status(400);
    throw new Error("Reset OTP has expired. Please request a new one.");
  }

  const isMatch = verifyOtpHash(otpCode, user.email, user.otpCode, "reset");
  if (!isMatch) {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { resetOtpAttempts: { increment: 1 } }
    });

    if (updated.resetOtpAttempts >= OTP_MAX_ATTEMPTS) {
      res.status(429);
      throw new Error("Maximum reset OTP attempts exceeded. Please request a new reset OTP.");
    }

    const remaining = OTP_MAX_ATTEMPTS - updated.resetOtpAttempts;
    res.status(400);
    throw new Error(`Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`);
  }

  const resetToken = createResetToken();
  const resetTokenHash = hashResetToken(resetToken, user.email);
  const resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

  const claimed = await prisma.user.updateMany({
    where: { id: user.id, otpCode: user.otpCode },
    data: {
      otpCode: null,
      otpExpiresAt: null,
      resetOtpAttempts: 0,
      resetTokenHash,
      resetTokenExpiresAt
    }
  });

  if (claimed.count !== 1) {
    res.status(409);
    throw new Error("Reset OTP has already been used or invalidated. Please request a new one.");
  }

  res.json({
    success: true,
    message: "OTP verified. Please enter your new password.",
    resetToken
  });
};

export const resetPassword = async (req, res) => {
  const channel = req.body.channel === "sms" ? "sms" : "email";
  const otpCode = String(req.body.otpCode || "").trim();
  const resetToken = String(req.body.resetToken || "").trim();
  const { newPassword, confirmPassword } = req.body;

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    res.status(400);
    throw new Error("Passwords do not match");
  }

  const user = await findUserForReset({
    channel,
    email: req.body.email,
    phone: req.body.phone
  });

  if (!user) {
    res.status(400);
    throw new Error("Invalid or expired reset request");
  }

  if (resetToken) {
    if (!user.resetTokenHash || !user.resetTokenExpiresAt) {
      res.status(400);
      throw new Error("Reset session is invalid or has already been used. Please request a new OTP.");
    }

    if (user.resetTokenExpiresAt < new Date()) {
      res.status(400);
      throw new Error("Reset session has expired. Please request a new OTP.");
    }

    const tokenValid = verifyResetTokenHash(resetToken, user.email, user.resetTokenHash);
    if (!tokenValid) {
      res.status(400);
      throw new Error("Invalid reset session. Please verify your OTP again.");
    }
  } else {
    if (!user.otpCode || !user.otpExpiresAt) {
      res.status(400);
      throw new Error("Invalid or expired reset OTP");
    }

    if (user.resetOtpAttempts >= OTP_MAX_ATTEMPTS) {
      res.status(429);
      throw new Error("Maximum reset OTP attempts exceeded. Please request a new reset OTP.");
    }

    if (user.otpExpiresAt < new Date()) {
      res.status(400);
      throw new Error("Reset OTP has expired. Please request a new one.");
    }

    const isMatch = verifyOtpHash(otpCode, user.email, user.otpCode, "reset");
    if (!isMatch) {
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { resetOtpAttempts: { increment: 1 } }
      });

      if (updated.resetOtpAttempts >= OTP_MAX_ATTEMPTS) {
        res.status(429);
        throw new Error("Maximum reset OTP attempts exceeded. Please request a new reset OTP.");
      }

      res.status(400);
      throw new Error("Invalid OTP");
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(newPassword, 10),
      otpCode: null,
      otpExpiresAt: null,
      resetOtpAttempts: 0,
      resetOtpSentAt: null,
      resetChannel: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null
    }
  });

  res.json({ success: true, message: "Password reset successfully! Please log in with your new password." });
};

export const getProfile = async (req, res) => {
  res.json({ success: true, user: req.user });
};
