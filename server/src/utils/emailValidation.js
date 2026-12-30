import dns from "node:dns/promises";

const BLOCKED_DOMAINS = new Set([
  "localhost",
  "example.com",
  "example.org",
  "example.net"
]);

const BLOCKED_TLDS = new Set(["local", "localhost", "test", "invalid", "internal", "arpa"]);

const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

export const isValidEmailFormat = (email) => {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254) return false;
  if (!EMAIL_REGEX.test(normalized)) return false;

  const [localPart, domain] = normalized.split("@");
  if (!localPart || !domain || localPart.length > 64 || domain.length > 253) return false;
  if (localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;

  if (BLOCKED_DOMAINS.has(domain)) return false;

  const labels = domain.split(".");
  if (labels.length < 2) return false;

  const tld = labels[labels.length - 1];
  if (BLOCKED_TLDS.has(tld)) return false;
  if (!/^(?:[a-z]{2,24}|xn--[a-z0-9-]{2,})$/i.test(tld)) return false;

  return labels.every((label) => label.length >= 1 && label.length <= 63 && !label.startsWith("-") && !label.endsWith("-"));
};

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      const timer = setTimeout(() => {
        const err = new Error("Email domain verification timed out");
        err.code = "ETIMEOUT";
        reject(err);
      }, ms);
      timer.unref?.();
    })
  ]);

/**
 * Validates format and verifies that the recipient domain publishes active MX DNS records.
 * Domain MX checks confirm mail-routing capability only, not individual mailbox existence.
 */
export const validateRegistrationEmail = async (rawEmail, resolveMxFn = dns.resolveMx) => {
  const email = normalizeEmail(rawEmail);

  if (!isValidEmailFormat(email)) {
    const err = new Error("Please enter a valid email address");
    err.statusCode = 400;
    throw err;
  }

  const domain = email.split("@")[1];

  try {
    const records = await withTimeout(resolveMxFn(domain), 5000);
    const hasValidMx = Array.isArray(records) && records.some((entry) => entry?.exchange && entry.exchange !== ".");
    if (!hasValidMx) {
      const err = new Error("Email domain does not accept incoming mail (no valid MX records found)");
      err.statusCode = 400;
      throw err;
    }
  } catch (err) {
    if (err.statusCode === 400) throw err;
    const domainErr = new Error("Invalid or unreachable email domain (no valid MX records found)");
    domainErr.statusCode = 400;
    throw domainErr;
  }

  return email;
};
