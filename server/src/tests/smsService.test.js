import { jest } from "@jest/globals";
import { getSmsConfig, sendResetOtpSms } from "../services/smsService.js";

describe("smsService real SMS provider integration", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  it("refuses mock or unconfigured SMS delivery instead of pretending success", async () => {
    process.env.SMS_PROVIDER = "mock";
    expect(() => getSmsConfig()).toThrow(/not enabled/i);
    await expect(sendResetOtpSms({ phone: "9000000000", otpCode: "123456" })).rejects.toThrow(
      /not enabled/i
    );

    process.env.SMS_PROVIDER = "twilio";
    process.env.TWILIO_ACCOUNT_SID = "your_twilio_account_sid";
    process.env.TWILIO_AUTH_TOKEN = "your_twilio_auth_token";
    process.env.TWILIO_PHONE_NUMBER = "+1234567890";

    expect(() => getSmsConfig()).toThrow(/not configured/i);
    await expect(sendResetOtpSms({ phone: "9000000000", otpCode: "123456" })).rejects.toThrow(
      /not configured/i
    );
  });

  it("sends SMS via Twilio REST API when Twilio credentials are configured", async () => {
    process.env.SMS_PROVIDER = "twilio";
    process.env.TWILIO_ACCOUNT_SID = "AC00000000000000000000000000000000";
    process.env.TWILIO_AUTH_TOKEN = "test_auth_token";
    process.env.TWILIO_PHONE_NUMBER = "+15005550006";
    process.env.SMS_DEFAULT_COUNTRY_CODE = "+91";

    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ sid: "SM123456", status: "queued" })
    }));

    const result = await sendResetOtpSms({ phone: "09876543210", otpCode: "654321" });
    expect(result).toEqual({ success: true, sid: "SM123456", status: "queued" });
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain("AC00000000000000000000000000000000");
    expect(options.method).toBe("POST");
    expect(options.body).toContain("To=%2B919876543210");
  });
});
