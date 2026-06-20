import { Sun, Moon } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";

// ─────────────────────────────────────────────
// THEME TOGGLE
// Single icon button — no label, no dropdown
// Icon itself communicates the action (sun = switch to light, moon = switch to dark)
// Kept deliberately small and unceremonious — it's a utility, not a feature
// ─────────────────────────────────────────────
const ThemeToggle = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle theme"
      className="flex items-center justify-center w-8 h-8 rounded border border-border text-text-muted hover:text-text hover:border-text-muted"
    >
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
};

export default ThemeToggle;