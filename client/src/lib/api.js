import axios from "axios";

export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
export const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "");

const api = axios.create({
  baseURL: API_BASE_URL
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("opss_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register");
    if (status === 401 && !isAuthAttempt && localStorage.getItem("opss_token")) {
      localStorage.removeItem("opss_token");
      localStorage.removeItem("opss_user");
      window.dispatchEvent(new Event("opss:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (err, fallback = "Something went wrong") => {
  if (!err?.response) {
    return "Network error: unable to reach the server. Please verify the backend is running.";
  }
  const data = err.response.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors
      .map((item) => item.msg || item.message || `${item.path || "Field"} is invalid`)
      .join(", ");
  }
  return data?.message || fallback;
};

export default api;
