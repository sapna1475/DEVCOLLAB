import { Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

// ─────────────────────────────────────────────
// LANDING PAGE
// Placeholder — we'll design this properly later
// For now just enough to test routing works
// ─────────────────────────────────────────────
const Landing = () => {
  const { user } = useAuthStore();

  return (
    <div className="max-w-2xl mx-auto px-4 py-16">
      <h1 className="text-xl font-semibold text-text mb-2">
        Code together, in real time
      </h1>
      <p className="text-sm text-text-muted mb-6">
        Create a room, share the link, and start coding with your team — no setup required.
      </p>

      {user ? (
        <Link
          to="/dashboard"
          className="inline-block text-sm bg-accent text-white px-3 py-1.5 rounded hover:opacity-90"
        >
          Go to dashboard
        </Link>
      ) : (
        <Link
          to="/register"
          className="inline-block text-sm bg-accent text-white px-3 py-1.5 rounded hover:opacity-90"
        >
          Get started
        </Link>
      )}
    </div>
  );
};

export default Landing;