/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"], // toggling a class on <html> switches theme, not media query
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // All colors reference CSS variables defined in index.css
        // This means one Tailwind class works correctly in both themes
        // e.g. bg-bg automatically becomes white in light mode, dark in dark mode
        bg: "var(--bg)",
        "bg-subtle": "var(--bg-subtle)",
        panel: "var(--panel)",
        border: "var(--border)",
        text: "var(--text)",
        "text-muted": "var(--text-muted)",
        accent: "var(--accent)",
        danger: "var(--danger)",
      },
      fontFamily: {
        // System font for all UI — not a "designed" display font
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Inter",
          "sans-serif",
        ],
        // Monospace ONLY used inside the Monaco editor and code blocks
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      borderRadius: {
        // Cap radius at 4px everywhere — sharp, functional, not pill-shaped
        DEFAULT: "4px",
        sm: "3px",
        md: "4px",
        lg: "4px", // intentionally same as md — we don't want big rounded cards
      },
      transitionDuration: {
        DEFAULT: "120ms", // fast, functional — not a "designed" animation
      },
    },
  },
  plugins: [],
}

