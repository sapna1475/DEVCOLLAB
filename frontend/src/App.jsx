import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { useAuthStore } from "./store/authStore";
import api from "./api/axios";

import Navbar from "./components/shared/Navbar";
import ProtectedRoute from "./components/shared/ProtectedRoute";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Editor from "./pages/Editor";

// ─────────────────────────────────────────────
// APP
// Root component — sets up routing and runs the silent session check on load
// ─────────────────────────────────────────────
function App() {
  const { setAuth, clearAuth, setLoading, isLoading } = useAuthStore();

  // ─────────────────────────────────────────────
  // SILENT SESSION RESTORE
  // Runs once when the app first loads (e.g. user refreshes the page)
  // Tries to use the httpOnly refresh cookie to get a new access token
  // If it works → user stays logged in without re-entering credentials
  // If it fails → user is treated as logged out (cookie missing/expired)
  // ─────────────────────────────────────────────
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const { data } = await api.post("/auth/refresh");

        // We have a new access token but not the user object yet — fetch it
        useAuthStore.getState().setAuth(null, data.accessToken);
        const meResponse = await api.get("/auth/me");

        setAuth(meResponse.data.user, data.accessToken);
      } catch (error) {
        // No valid refresh cookie — user is simply not logged in
        clearAuth();
      }
    };

    restoreSession();
  }, []);

  // Show nothing (or a minimal loader) while we check session status
  // Prevents a flash of the login page before we know the user is logged in
  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-bg">
        <span className="text-sm text-text-muted">Loading...</span>
      </div>
    );
  }

  return (
    <BrowserRouter>
      {/* Toast notifications — styled plain, matches the theme tokens */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: "var(--panel)",
            color: "var(--text)",
            border: "1px solid var(--border)",
            borderRadius: "4px",
            fontSize: "13px",
          },
        }}
      />

      <Navbar />

      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Private routes — wrapped in ProtectedRoute */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/room/:roomId"
          element={
            <ProtectedRoute>
              <Editor />
            </ProtectedRoute>
          }
        />

        {/* Catch-all — redirect unknown routes to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;