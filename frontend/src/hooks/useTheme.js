import { useEffect, useState } from "react";

// ─────────────────────────────────────────────
// useTheme HOOK
// Manages light/dark theme by toggling a "dark" class on <html>
// Persists choice to localStorage so it survives page refresh
// Defaults to system preference on first visit (no flash of wrong theme)
// ─────────────────────────────────────────────
export const useTheme = () => {
  const [theme, setTheme] = useState(() => {
    // Check localStorage first — respects user's explicit past choice
    const stored = localStorage.getItem("theme");
    if (stored) return stored;

    // Fall back to OS-level preference if no stored choice exists
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  });

  // Whenever theme state changes, sync it to the DOM and localStorage
  useEffect(() => {
    const root = document.documentElement;

    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    localStorage.setItem("theme", theme);
  }, [theme]);

  // Toggle function — flips between light and dark
  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return { theme, toggleTheme };
};