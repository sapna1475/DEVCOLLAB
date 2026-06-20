import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import api from "../../api/axios";
import ThemeToggle from "./ThemeToggle";

// ─────────────────────────────────────────────
// NAVBAR
// Deliberately plain — logo text, a few links, theme toggle, user menu
// No gradient logo, no shadow, just a 1px bottom border to separate from content
// Height is fixed and compact (48px) like a real tool, not a marketing header
// ─────────────────────────────────────────────
const Navbar = () => {
  const { user, clearAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      // Even if the request fails, clear local state so user isn't stuck
      console.error("Logout request failed:", error);
    } finally {
      clearAuth();
      navigate("/login");
    }
  };

  return (
    <nav className="h-12 border-b border-border bg-bg flex items-center justify-between px-4">
      {/* Left side — logo + primary nav */}
      <div className="flex items-center gap-6">
        <Link to="/" className="text-sm font-semibold text-text">
          devcollab
        </Link>

        {user && (
          <Link
            to="/dashboard"
            className="text-sm text-text-muted hover:text-text"
          >
            Dashboard
          </Link>
        )}
      </div>

      {/* Right side — theme toggle + user info */}
      <div className="flex items-center gap-3">
        <ThemeToggle />

        {user ? (
          <div className="flex items-center gap-3 pl-3 border-l border-border">
            <span className="text-sm text-text-muted">{user.name}</span>
            <button
              onClick={handleLogout}
              className="text-sm text-text-muted hover:text-text"
            >
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="text-sm text-text-muted hover:text-text px-2 py-1"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="text-sm bg-accent text-white px-3 py-1.5 rounded hover:opacity-90"
            >
              Sign up
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
