import express from "express";
import rateLimit from "express-rate-limit";
import { body } from "express-validator";
import {
  forgotPassword,
  getProfile,
  loginUser,
  registerUser,
  resendOtp,
  resetPassword,
  verifyOtp,
  verifyResetOtp
} from "../controllers/authController.js";
import validateRequest from "../middleware/validateRequest.js";
import asyncHandler from "../middleware/asyncHandler.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

const isTestEnv = process.env.NODE_ENV === "test";

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP requests from this IP. Please try again later."
  }
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 200 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many verification attempts from this IP. Please try again later."
  }
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 200 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts from this IP. Please try again later."
  }
});

router.post(
  "/register",
  otpSendLimiter,
  [
    body("fullName").trim().notEmpty().withMessage("Full name is required"),
    body("email").trim().isEmail().withMessage("Please enter a valid email address"),
    body("phone").trim().notEmpty().withMessage("Phone number is required"),
    body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
    body("role").isIn(["citizen", "police", "admin"]).withMessage("Please select a valid role")
  ],
  validateRequest,
  asyncHandler(registerUser)
);

router.post(
  "/verify-otp",
  otpVerifyLimiter,
  [
    body("email").trim().isEmail().withMessage("Please enter a valid email address"),
    body("otpCode")
      .trim()
      .isLength({ min: 6, max: 6 })
      .isNumeric()
      .withMessage("OTP must be a 6-digit number")
  ],
  validateRequest,
  asyncHandler(verifyOtp)
);

router.post(
  "/resend-otp",
  otpSendLimiter,
  [body("email").trim().isEmail().withMessage("Please enter a valid email address")],
  validateRequest,
  asyncHandler(resendOtp)
);

router.post(
  "/login",
  loginLimiter,
  [
    body("identifier").trim().notEmpty().withMessage("Email or phone is required"),
    body("password").notEmpty().withMessage("Password is required")
  ],
  validateRequest,
  asyncHandler(loginUser)
);

const validateResetTarget = [
  body("channel").optional().isIn(["email", "sms"]).withMessage("Recovery channel must be email or sms"),
  body("email").custom((value, { req }) => {
    if (req.body.channel !== "sms") {
      if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) {
        throw new Error("Please enter a valid email address");
      }
    }
    return true;
  }),
  body("phone").custom((value, { req }) => {
    if (req.body.channel === "sms" && !String(value || "").trim()) {
      throw new Error("Please enter a valid mobile number");
    }
    return true;
  })
];

router.post(
  "/forgot-password",
  otpSendLimiter,
  validateResetTarget,
  validateRequest,
  asyncHandler(forgotPassword)
);

router.post(
  "/verify-reset-otp",
  otpVerifyLimiter,
  [
    ...validateResetTarget,
    body("otpCode")
      .trim()
      .isLength({ min: 6, max: 6 })
      .isNumeric()
      .withMessage("OTP must be a 6-digit number")
  ],
  validateRequest,
  asyncHandler(verifyResetOtp)
);

router.post(
  "/reset-password",
  otpVerifyLimiter,
  [
    ...validateResetTarget,
    body("resetToken").optional().isString().trim().notEmpty(),
    body("otpCode").custom((value, { req }) => {
      if (!req.body.resetToken && !/^\d{6}$/.test(String(value || "").trim())) {
        throw new Error("OTP must be a 6-digit number");
      }
      return true;
    }),
    body("newPassword").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
    body("confirmPassword").custom((value, { req }) => {
      if (value !== undefined && value !== req.body.newPassword) {
        throw new Error("Passwords do not match");
      }
      return true;
    })
  ],
  validateRequest,
  asyncHandler(resetPassword)
);

router.get("/me", protect, asyncHandler(getProfile));

export default router;
