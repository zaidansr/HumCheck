/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        obsidian: "#0B0F14",
        panel: "#111722",
        "panel-elevated": "#161E2C",
        "panel-border": "#1E293B",
        healthy: "#10B981",
        warning: "#F59E0B",
        critical: "#EF4444",
        spectral: "#38BDF8",
      },
    },
  },
  plugins: [],
};
