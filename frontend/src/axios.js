import axios from "axios";
import { useAuthStore } from "../store/authStore";

// ─────────────────────────────────────────────
// AXIOS INSTANCE
// Base URL points to our backend API
// withCredentials: true → sends the httpOnly refresh cookie with every request
// ─────────────────────────────────────────────
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
});

// ─────────────────────────────────────────────
// REQUEST INTERCEPTOR
// Attaches the access token to every outgoing request automatically
// So we never have to manually add the header in every API call
// ─────────────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─────────────────────────────────────────────
// RESPONSE INTERCEPTOR
// If a request fails with 401 (expired access token), we try ONE silent
// refresh using the httpOnly cookie, then retry the original request.
// If refresh also fails, we log the user out.
// _retry flag prevents an infinite loop of refreshing forever.
// ─────────────────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Call refresh endpoint — browser automatically sends the httpOnly cookie
        const { data } = await axios.post(
          `${api.defaults.baseURL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        // Save new access token and retry the original failed request
        useAuthStore.getState().setAuth(useAuthStore.getState().user, data.accessToken);
        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed too — session is truly expired, log out
        useAuthStore.getState().clearAuth();
        window.location.href = "/login";
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;