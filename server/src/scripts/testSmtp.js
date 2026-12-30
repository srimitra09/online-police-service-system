import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { verifySmtpConnection } from "../services/mailService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../../.env");
dotenv.config({ path: envPath });

const run = async () => {
  console.log("OPSS Gmail SMTP Diagnostic Test");
  console.log(`Loaded .env from: ${envPath}`);

  const result = await verifySmtpConnection();
  const { snapshot } = result;

  console.log(`SMTP Host: ${snapshot.host || "(not set)"}`);
  console.log(`SMTP Port: ${snapshot.port} (secure=${snapshot.secure})`);
  console.log(`SMTP_USER configured: ${snapshot.userConfigured} (${snapshot.userMasked})`);
  console.log(`SMTP_PASS configured: ${snapshot.passConfigured}${snapshot.passConfigured ? ` (length=${snapshot.passLength})` : ""}`);
  console.log(`SMTP_FROM configured: ${snapshot.fromConfigured}`);

  if (snapshot.isGmailHost && snapshot.passConfigured && snapshot.passLength !== 16) {
    console.warn(
      `WARNING: Gmail App Passwords are 16 characters, but SMTP_PASS is ${snapshot.passLength} characters after stripping spaces.`
    );
  }

  if (result.ok) {
    console.log("SMTP Connection: SUCCESS");
    console.log("SMTP Authentication: SUCCESS");
    console.log("Result: SUCCESS - Gmail SMTP is ready to send verification emails.");
    process.exit(0);
  }

  console.error(`SMTP Connection: ${result.connectionSuccess ? "SUCCESS" : "FAILURE"}`);
  console.error("SMTP Authentication: FAILURE");
  console.error(`Error Category: ${result.category}`);
  if (result.errorCode) console.error(`Error Code: ${result.errorCode}`);
  if (result.responseCode) console.error(`SMTP Response Code: ${result.responseCode}`);
  console.error(`Result: FAILURE - ${result.message}`);

  if (result.category === "AUTH_FAILED" || result.category === "CONFIG_MISSING_OR_PLACEHOLDER") {
    console.error(
      "Action Required: Set your real Gmail address in SMTP_USER/SMTP_FROM and a valid 16-character Gmail App Password in SMTP_PASS inside server/.env."
    );
  }

  process.exit(1);
};

run();
