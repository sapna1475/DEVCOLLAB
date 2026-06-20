import { Navigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";

// ─────────────────────────────────────────────
// PROTECTED ROUTE
// Wraps any page that requires authentication
// If no user is logged in, redirect to /login instead of rendering the page
// Usage: <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
// ─────────────────────────────────────────────
const ProtectedRoute = ({ children }) => {
  const { user } = useAuthStore();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;