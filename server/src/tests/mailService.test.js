import { getSmtpConfig, getSmtpDiagnosticsSnapshot, sendOtpEmail } from "../services/mailService.js";

describe("mailService SMTP configuration", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects placeholder or missing Gmail SMTP credentials", async () => {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "your_actual_gmail@gmail.com";
    process.env.SMTP_PASS = "your_gmail_app_password";
    process.env.SMTP_FROM = "your_actual_gmail@gmail.com";

    const snapshot = getSmtpDiagnosticsSnapshot();
    expect(snapshot.userConfigured).toBe(false);
    expect(snapshot.passConfigured).toBe(false);
    expect(snapshot.userIsPlaceholder).toBe(true);

    expect(() => getSmtpConfig()).toThrow(/not configured/i);
    await expect(
      sendOtpEmail({ to: "test@gmail.com", fullName: "Test", otpCode: "123456" })
    ).rejects.toThrow(/not configured/i);
  });

  it("parses valid Gmail SMTP env vars and strips whitespace from Gmail App Password", () => {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "opss.sender@gmail.com";
    process.env.SMTP_PASS = "abcd efgh ijkl mnop";
    process.env.SMTP_FROM = "opss.sender@gmail.com";

    const config = getSmtpConfig();
    expect(config).toEqual({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      user: "opss.sender@gmail.com",
      pass: "abcdefghijklmnop",
      from: "opss.sender@gmail.com"
    });
  });
});
