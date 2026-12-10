import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#07090d",
        panel: "#0f131a",
        panel2: "#151b24",
        line: "#222a36",
        ink: "#e8edf4",
        mute: "#8b96a8",
        brand: "#fc4c02",
        lime: "#c6f432",
        cyan: "#22d3ee",
        rose: "#fb7185",
        amber: "#fbbf24",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
