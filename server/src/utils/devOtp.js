export const withDevOtp = (otpCode) => {
  const isDev = process.env.NODE_ENV !== "production";
  return isDev ? { devOtp: otpCode } : {};
};
