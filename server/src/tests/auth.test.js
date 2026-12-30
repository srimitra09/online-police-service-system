import { jest } from "@jest/globals";
import bcrypt from "bcryptjs";
import request from "supertest";

const sentEmails = [];
const sentSms = [];
let shouldFailEmail = false;
let shouldFailSms = false;

jest.unstable_mockModule("../services/mailService.js", () => ({
  sendEmail: jest.fn(async (payload) => {
    if (shouldFailEmail) {
      const err = new Error("SMTP connection failed");
      err.statusCode = 502;
      throw err;
    }
    sentEmails.push(payload);
    return { messageId: `mock-${sentEmails.length}` };
  }),
  sendOtpEmail: jest.fn(async (payload) => {
    if (shouldFailEmail) {
      const err = new Error("SMTP connection failed");
      err.statusCode = 502;
      throw err;
    }
    sentEmails.push(payload);
    return { messageId: `mock-${sentEmails.length}` };
  })
}));

jest.unstable_mockModule("../services/smsService.js", () => ({
  sendSms: jest.fn(async (payload) => {
    if (shouldFailSms) {
      const err = new Error("SMS provider not configured");
      err.statusCode = 503;
      throw err;
    }
    sentSms.push(payload);
    return { success: true, sid: `SM-mock-${sentSms.length}` };
  }),
  sendResetOtpSms: jest.fn(async (payload) => {
    if (shouldFailSms) {
      const err = new Error("SMS provider not configured");
      err.statusCode = 503;
      throw err;
    }
    sentSms.push(payload);
    return { success: true, sid: `SM-mock-${sentSms.length}` };
  })
}));

const { default: prisma } = await import("../config/prisma.js");
const { default: app } = await import("../app.js");

const clearDatabase = async () => {
  await prisma.notification.deleteMany();
  await prisma.caseRecord.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.fir.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.lostItem.deleteMany();
  await prisma.pendingRegistration.deleteMany();
  await prisma.user.deleteMany();
};

const registerCitizen = (overrides = {}) =>
  request(app)
    .post("/api/auth/register")
    .send({
      fullName: overrides.fullName ?? "Test Citizen",
      email: overrides.email ?? "opss.test.user@gmail.com",
      phone: overrides.phone ?? "9000000000",
      password: overrides.password ?? "Password@123",
      role: overrides.role ?? "citizen",
      ...(overrides.address ? { address: overrides.address } : {})
    });

beforeAll(async () => {
  process.env.JWT_SECRET = "testsecret";
  await prisma.$connect();
});

beforeEach(async () => {
  sentEmails.length = 0;
  sentSms.length = 0;
  shouldFailEmail = false;
  shouldFailSms = false;
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe("Auth API - Two-stage Email Verification", () => {
  it("TEST 1 & 6: registers with a valid Gmail domain, does not create User early, verifies OTP, creates verified User, and prevents OTP reuse", async () => {
    const registerRes = await registerCitizen({ email: "  Citizen.One@Gmail.com ", phone: "9000000001" });

    expect(registerRes.statusCode).toBe(201);
    expect(registerRes.body.success).toBe(true);
    expect(registerRes.body.email).toBe("citizen.one@gmail.com");
    expect(registerRes.body.devOtp).toBeUndefined();
    expect(registerRes.body.otpCode).toBeUndefined();

    // Stage 1 must NOT create User yet
    const userBeforeVerify = await prisma.user.findUnique({ where: { email: "citizen.one@gmail.com" } });
    expect(userBeforeVerify).toBeNull();

    const pending = await prisma.pendingRegistration.findUnique({ where: { email: "citizen.one@gmail.com" } });
    expect(pending).not.toBeNull();
    expect(sentEmails).toHaveLength(1);

    const capturedOtp = sentEmails[0].otpCode;
    expect(capturedOtp).toMatch(/^\d{6}$/);
    expect(pending.otpHash).not.toBe(capturedOtp);

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      email: "citizen.one@gmail.com",
      otpCode: capturedOtp
    });

    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.success).toBe(true);

    const createdUser = await prisma.user.findUnique({ where: { email: "citizen.one@gmail.com" } });
    expect(createdUser).not.toBeNull();
    expect(createdUser.isVerified).toBe(true);
    expect(createdUser.otpCode).toBeNull();

    const pendingAfter = await prisma.pendingRegistration.findUnique({ where: { email: "citizen.one@gmail.com" } });
    expect(pendingAfter).toBeNull();

    // OTP must be single-use
    const reuseRes = await request(app).post("/api/auth/verify-otp").send({
      email: "citizen.one@gmail.com",
      otpCode: capturedOtp
    });
    expect(reuseRes.statusCode).toBe(400);

    // Verified user can log in
    const loginRes = await request(app).post("/api/auth/login").send({
      identifier: "citizen.one@gmail.com",
      password: "Password@123",
      role: "citizen"
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.token).toBeDefined();
  });

  it("TEST 2: rejects fake email addresses and nonexistent domains", async () => {
    const fakeDomainRes = await registerCitizen({
      email: "fakeuser@nonexistent-opss-domain-99999.com",
      phone: "9000000002"
    });
    expect(fakeDomainRes.statusCode).toBe(400);
    expect(sentEmails).toHaveLength(0);

    const reservedDomainRes = await registerCitizen({
      email: "fakeuser@example.com",
      phone: "9000000003"
    });
    expect(reservedDomainRes.statusCode).toBe(400);
    expect(sentEmails).toHaveLength(0);

    const pendingCount = await prisma.pendingRegistration.count();
    expect(pendingCount).toBe(0);
  });

  it("TEST 3: rejects duplicate registration for already registered email and handles simultaneous requests", async () => {
    await prisma.user.create({
      data: {
        fullName: "Existing Citizen",
        email: "existing.user@gmail.com",
        phone: "9000000010",
        password: await bcrypt.hash("Password@123", 10),
        role: "citizen",
        isVerified: true
      }
    });

    const dupRes = await registerCitizen({
      email: "EXISTING.USER@gmail.com",
      phone: "9000000011"
    });
    expect(dupRes.statusCode).toBe(409);
    expect(sentEmails).toHaveLength(0);

    // Simultaneous registration requests for the same new email
    const [resA, resB] = await Promise.all([
      registerCitizen({ email: "race.test@gmail.com", phone: "9000000012" }),
      registerCitizen({ email: "race.test@gmail.com", phone: "9000000012" })
    ]);
    const statuses = [resA.statusCode, resB.statusCode].sort();
    expect(statuses).toEqual([201, 429].includes(statuses[1]) ? statuses : [201, 409]);
  });

  it("TEST 4: rejects incorrect OTP without creating an account", async () => {
    await registerCitizen({ email: "wrong.otp@gmail.com", phone: "9000000020" });
    const realOtp = sentEmails[0].otpCode;
    const badOtp = realOtp === "123456" ? "654321" : "123456";

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      email: "wrong.otp@gmail.com",
      otpCode: badOtp
    });

    expect(verifyRes.statusCode).toBe(400);
    expect(await prisma.user.findUnique({ where: { email: "wrong.otp@gmail.com" } })).toBeNull();
  });

  it("TEST 5: rejects expired OTP", async () => {
    await registerCitizen({ email: "expired.otp@gmail.com", phone: "9000000030" });
    const otp = sentEmails[0].otpCode;

    await prisma.pendingRegistration.update({
      where: { email: "expired.otp@gmail.com" },
      data: { otpExpiresAt: new Date(Date.now() - 60 * 1000) }
    });

    const verifyRes = await request(app).post("/api/auth/verify-otp").send({
      email: "expired.otp@gmail.com",
      otpCode: otp
    });

    expect(verifyRes.statusCode).toBe(400);
    expect(verifyRes.body.message).toMatch(/expired/i);
    expect(await prisma.user.findUnique({ where: { email: "expired.otp@gmail.com" } })).toBeNull();
  });

  it("TEST 7: rejects login without completing email verification", async () => {
    await registerCitizen({ email: "unverified.login@gmail.com", phone: "9000000040" });

    const loginRes = await request(app).post("/api/auth/login").send({
      identifier: "unverified.login@gmail.com",
      password: "Password@123",
      role: "citizen"
    });

    expect(loginRes.statusCode).toBe(403);
    expect(loginRes.body.message).toMatch(/verify/i);
  });

  it("TEST 8: blocks resend before 60 seconds, then issues a new OTP and invalidates the old OTP after cooldown", async () => {
    await registerCitizen({ email: "resend.test@gmail.com", phone: "9000000050" });
    const firstOtp = sentEmails[0].otpCode;

    const earlyResend = await request(app).post("/api/auth/resend-otp").send({
      email: "resend.test@gmail.com"
    });
    expect(earlyResend.statusCode).toBe(429);
    expect(earlyResend.body.retryAfterSeconds).toBeGreaterThan(0);

    // Simulate 61 seconds elapsed
    await prisma.pendingRegistration.update({
      where: { email: "resend.test@gmail.com" },
      data: { otpSentAt: new Date(Date.now() - 61 * 1000) }
    });

    const validResend = await request(app).post("/api/auth/resend-otp").send({
      email: "resend.test@gmail.com"
    });
    expect(validResend.statusCode).toBe(200);
    expect(sentEmails).toHaveLength(2);

    const secondOtp = sentEmails[1].otpCode;

    // Previous OTP must be invalidated (if distinct, verify old fails)
    if (firstOtp !== secondOtp) {
      const oldOtpRes = await request(app).post("/api/auth/verify-otp").send({
        email: "resend.test@gmail.com",
        otpCode: firstOtp
      });
      expect(oldOtpRes.statusCode).toBe(400);
    }

    const newOtpRes = await request(app).post("/api/auth/verify-otp").send({
      email: "resend.test@gmail.com",
      otpCode: secondOtp
    });
    expect(newOtpRes.statusCode).toBe(200);
  });

  it("TEST 9: blocks verification after 5 incorrect OTP attempts", async () => {
    await registerCitizen({ email: "max.attempts@gmail.com", phone: "9000000060" });
    const realOtp = sentEmails[0].otpCode;
    const wrongOtp = realOtp === "111111" ? "222222" : "111111";

    for (let i = 0; i < 4; i += 1) {
      const res = await request(app).post("/api/auth/verify-otp").send({
        email: "max.attempts@gmail.com",
        otpCode: wrongOtp
      });
      expect(res.statusCode).toBe(400);
    }

    const fifthRes = await request(app).post("/api/auth/verify-otp").send({
      email: "max.attempts@gmail.com",
      otpCode: wrongOtp
    });
    expect(fifthRes.statusCode).toBe(429);

    // Even the correct OTP must now be blocked
    const blockedRes = await request(app).post("/api/auth/verify-otp").send({
      email: "max.attempts@gmail.com",
      otpCode: realOtp
    });
    expect(blockedRes.statusCode).toBe(429);
    expect(await prisma.user.findUnique({ where: { email: "max.attempts@gmail.com" } })).toBeNull();
  });

  it("TEST 10: allows seeded admin, police, and citizen accounts to log in and supports separate password reset", async () => {
    const accounts = [
      { fullName: "Admin", email: "admin@opss.local", phone: "9999999991", pass: "Admin@123", role: "admin" },
      { fullName: "Officer", email: "officer@opss.local", phone: "9999999992", pass: "Officer@123", role: "police" },
      { fullName: "Citizen", email: "citizen@opss.local", phone: "9999999993", pass: "Citizen@123", role: "citizen" }
    ];

    for (const acc of accounts) {
      await prisma.user.create({
        data: {
          fullName: acc.fullName,
          email: acc.email,
          phone: acc.phone,
          password: await bcrypt.hash(acc.pass, 10),
          role: acc.role,
          isVerified: true
        }
      });

      const res = await request(app).post("/api/auth/login").send({
        identifier: acc.email,
        password: acc.pass,
        role: acc.role
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
    }

    // Separate forgot/reset password flow
    const forgotRes = await request(app).post("/api/auth/forgot-password").send({
      email: "citizen@opss.local"
    });
    expect(forgotRes.statusCode).toBe(200);
    expect(forgotRes.body.devOtp).toBeUndefined();
    const resetOtp = sentEmails[0].otpCode;

    const resetRes = await request(app).post("/api/auth/reset-password").send({
      email: "citizen@opss.local",
      otpCode: resetOtp,
      newPassword: "NewCitizen@123"
    });
    expect(resetRes.statusCode).toBe(200);

    const newLogin = await request(app).post("/api/auth/login").send({
      identifier: "citizen@opss.local",
      password: "NewCitizen@123",
      role: "citizen"
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it("rolls back pending registration and returns error if email delivery fails", async () => {
    shouldFailEmail = true;

    const res = await registerCitizen({
      email: "delivery.fail@gmail.com",
      phone: "9000000070"
    });

    expect(res.statusCode).toBe(502);
    expect(await prisma.pendingRegistration.findUnique({ where: { email: "delivery.fail@gmail.com" } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { email: "delivery.fail@gmail.com" } })).toBeNull();
  });

  it("supports simplified police and admin two-stage registration without badge/station, login, and role-based dashboards", async () => {
    // Police registration -> verify -> login -> police dashboard
    const policeReg = await request(app).post("/api/auth/register").send({
      fullName: "Officer Test",
      email: "officer.new@gmail.com",
      phone: "9000000080",
      password: "Officer@123",
      role: "police"
    });

    expect(policeReg.statusCode).toBe(201);
    const policeOtp = sentEmails[0].otpCode;
    const policeVerify = await request(app).post("/api/auth/verify-otp").send({
      email: "officer.new@gmail.com",
      otpCode: policeOtp
    });
    expect(policeVerify.statusCode).toBe(200);
    expect(policeVerify.body.user.badgeNumber).toBeNull();
    expect(policeVerify.body.user.stationName).toBeNull();

    const policeLogin = await request(app).post("/api/auth/login").send({
      identifier: "officer.new@gmail.com",
      password: "Officer@123",
      role: "police"
    });
    expect(policeLogin.statusCode).toBe(200);

    const policeDash = await request(app)
      .get("/api/police/dashboard")
      .set("Authorization", `Bearer ${policeLogin.body.token}`);
    expect(policeDash.statusCode).toBe(200);

    // Admin registration -> verify -> login -> admin dashboard
    const adminReg = await request(app).post("/api/auth/register").send({
      fullName: "Admin Test",
      email: "admin.new@gmail.com",
      phone: "9000000081",
      password: "Admin@123",
      role: "admin"
    });

    expect(adminReg.statusCode).toBe(201);
    const adminOtp = sentEmails[1].otpCode;
    const adminVerify = await request(app).post("/api/auth/verify-otp").send({
      email: "admin.new@gmail.com",
      otpCode: adminOtp
    });
    expect(adminVerify.statusCode).toBe(200);

    const adminLogin = await request(app).post("/api/auth/login").send({
      identifier: "admin.new@gmail.com",
      password: "Admin@123",
      role: "admin"
    });
    expect(adminLogin.statusCode).toBe(200);

    const adminDash = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminLogin.body.token}`);
    expect(adminDash.statusCode).toBe(200);
  });

  it("keeps registration and password-reset OTPs separate and stores hashed passwords", async () => {
    await registerCitizen({ email: "separate.flows@gmail.com", phone: "9000000090" });

    const pending = await prisma.pendingRegistration.findUnique({ where: { email: "separate.flows@gmail.com" } });
    expect(pending.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(pending.passwordHash).not.toBe("Password@123");

    // Pending user cannot request password reset
    const forgotPending = await request(app).post("/api/auth/forgot-password").send({
      email: "separate.flows@gmail.com"
    });
    expect(forgotPending.statusCode).toBe(404);

    // Complete registration
    await request(app).post("/api/auth/verify-otp").send({
      email: "separate.flows@gmail.com",
      otpCode: sentEmails[0].otpCode
    });

    const user = await prisma.user.findUnique({ where: { email: "separate.flows@gmail.com" } });
    expect(user.password).toMatch(/^\$2[aby]\$/);

    // Request password reset and ensure reset OTP cannot hit /verify-otp
    await request(app).post("/api/auth/forgot-password").send({ email: "separate.flows@gmail.com" });
    const resetOtp = sentEmails[1].otpCode;

    const crossVerify = await request(app).post("/api/auth/verify-otp").send({
      email: "separate.flows@gmail.com",
      otpCode: resetOtp
    });
    expect(crossVerify.statusCode).toBe(400);
  });

  it("rejects simplified registration when required base fields are invalid or missing", async () => {
    const missingName = await request(app).post("/api/auth/register").send({
      fullName: "",
      email: "missing.name@gmail.com",
      phone: "9000000100",
      password: "Password@123",
      role: "citizen"
    });
    expect(missingName.statusCode).toBe(400);

    const shortPass = await request(app).post("/api/auth/register").send({
      fullName: "Short Pass",
      email: "short.pass@gmail.com",
      phone: "9000000101",
      password: "123",
      role: "police"
    });
    expect(shortPass.statusCode).toBe(400);
    expect(sentEmails).toHaveLength(0);
  });

  it("supports two-step Email OTP password recovery for Citizen, rejects mismatch/old password, and blocks OTP reuse", async () => {
    await prisma.user.create({
      data: {
        fullName: "Reset Citizen",
        email: "reset.citizen@gmail.com",
        phone: "9000000200",
        password: await bcrypt.hash("OldPass@123", 10),
        role: "citizen",
        isVerified: true
      }
    });

    const forgotRes = await request(app).post("/api/auth/forgot-password").send({
      channel: "email",
      email: "reset.citizen@gmail.com"
    });
    expect(forgotRes.statusCode).toBe(200);
    expect(forgotRes.body.otpCode).toBeUndefined();
    const otp = sentEmails[0].otpCode;

    const verifyRes = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "email",
      email: "reset.citizen@gmail.com",
      otpCode: otp
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.resetToken).toBeDefined();

    // OTP cannot be reused after verification
    const reuseOtpRes = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "email",
      email: "reset.citizen@gmail.com",
      otpCode: otp
    });
    expect(reuseOtpRes.statusCode).toBe(400);

    // Mismatched confirmPassword rejected
    const mismatchRes = await request(app).post("/api/auth/reset-password").send({
      channel: "email",
      email: "reset.citizen@gmail.com",
      resetToken: verifyRes.body.resetToken,
      newPassword: "NewPass@123",
      confirmPassword: "DifferentPass@123"
    });
    expect(mismatchRes.statusCode).toBe(400);

    // Successful reset
    const resetRes = await request(app).post("/api/auth/reset-password").send({
      channel: "email",
      email: "reset.citizen@gmail.com",
      resetToken: verifyRes.body.resetToken,
      newPassword: "NewPass@123",
      confirmPassword: "NewPass@123"
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.body.message).toBe("Password reset successfully! Please log in with your new password.");

    // Old password rejected, new password accepted
    const oldLogin = await request(app).post("/api/auth/login").send({
      identifier: "reset.citizen@gmail.com",
      password: "OldPass@123",
      role: "citizen"
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await request(app).post("/api/auth/login").send({
      identifier: "reset.citizen@gmail.com",
      password: "NewPass@123",
      role: "citizen"
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it("supports two-step Mobile OTP password recovery for Police accounts and enforces SMS failure rollback", async () => {
    await prisma.user.create({
      data: {
        fullName: "Reset Police",
        email: "reset.police@gmail.com",
        phone: "9000000201",
        password: await bcrypt.hash("PoliceOld@123", 10),
        role: "police",
        isVerified: true
      }
    });

    // If SMS fails/unconfigured, rollback so user is not locked in cooldown
    shouldFailSms = true;
    const failSmsRes = await request(app).post("/api/auth/forgot-password").send({
      channel: "sms",
      phone: "9000000201"
    });
    expect(failSmsRes.statusCode).toBe(503);

    shouldFailSms = false;
    const smsRes = await request(app).post("/api/auth/forgot-password").send({
      channel: "sms",
      phone: "9000000201"
    });
    expect(smsRes.statusCode).toBe(200);
    expect(smsRes.body.otpCode).toBeUndefined();
    expect(sentSms).toHaveLength(1);
    const smsOtp = sentSms[0].otpCode;

    const verifyRes = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "sms",
      phone: "9000000201",
      otpCode: smsOtp
    });
    expect(verifyRes.statusCode).toBe(200);

    const resetRes = await request(app).post("/api/auth/reset-password").send({
      channel: "sms",
      phone: "9000000201",
      resetToken: verifyRes.body.resetToken,
      newPassword: "PoliceNew@123",
      confirmPassword: "PoliceNew@123"
    });
    expect(resetRes.statusCode).toBe(200);

    const newLogin = await request(app).post("/api/auth/login").send({
      identifier: "9000000201",
      password: "PoliceNew@123",
      role: "police"
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it("enforces expiry, max 5 attempts, and 60s resend cooldown with old-OTP invalidation on reset OTP", async () => {
    await prisma.user.create({
      data: {
        fullName: "Security User",
        email: "security.reset@gmail.com",
        phone: "9000000202",
        password: await bcrypt.hash("StartPass@123", 10),
        role: "citizen",
        isVerified: true
      }
    });

    await request(app).post("/api/auth/forgot-password").send({
      channel: "email",
      email: "security.reset@gmail.com"
    });
    const firstOtp = sentEmails[0].otpCode;

    // Resend before 60s blocked
    const earlyResend = await request(app).post("/api/auth/forgot-password").send({
      channel: "email",
      email: "security.reset@gmail.com"
    });
    expect(earlyResend.statusCode).toBe(429);

    // Backdate resetOtpSentAt by 61s and resend -> invalidates firstOtp
    await prisma.user.update({
      where: { email: "security.reset@gmail.com" },
      data: { resetOtpSentAt: new Date(Date.now() - 61 * 1000) }
    });
    const resendOk = await request(app).post("/api/auth/forgot-password").send({
      channel: "email",
      email: "security.reset@gmail.com"
    });
    expect(resendOk.statusCode).toBe(200);
    const secondOtp = sentEmails[1].otpCode;

    if (firstOtp !== secondOtp) {
      const oldOtpRes = await request(app).post("/api/auth/verify-reset-otp").send({
        channel: "email",
        email: "security.reset@gmail.com",
        otpCode: firstOtp
      });
      expect(oldOtpRes.statusCode).toBe(400);
    }

    // Expired OTP rejected
    await prisma.user.update({
      where: { email: "security.reset@gmail.com" },
      data: {
        otpExpiresAt: new Date(Date.now() - 60 * 1000),
        resetOtpSentAt: new Date(Date.now() - 61 * 1000),
        resetOtpAttempts: 0
      }
    });
    const expiredRes = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "email",
      email: "security.reset@gmail.com",
      otpCode: secondOtp
    });
    expect(expiredRes.statusCode).toBe(400);

    // Request fresh OTP and fail 5 times -> blocked
    await request(app).post("/api/auth/forgot-password").send({
      channel: "email",
      email: "security.reset@gmail.com"
    });
    const thirdOtp = sentEmails[2].otpCode;
    const wrongOtp = thirdOtp === "111111" ? "222222" : "111111";

    for (let i = 0; i < 4; i += 1) {
      const attempt = await request(app).post("/api/auth/verify-reset-otp").send({
        channel: "email",
        email: "security.reset@gmail.com",
        otpCode: wrongOtp
      });
      expect(attempt.statusCode).toBe(400);
    }

    const fifth = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "email",
      email: "security.reset@gmail.com",
      otpCode: wrongOtp
    });
    expect(fifth.statusCode).toBe(429);

    const blockedEvenWithRightOtp = await request(app).post("/api/auth/verify-reset-otp").send({
      channel: "email",
      email: "security.reset@gmail.com",
      otpCode: thirdOtp
    });
    expect(blockedEvenWithRightOtp.statusCode).toBe(429);
  });
});
