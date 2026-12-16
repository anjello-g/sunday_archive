import type { Config } from "tailwindcss";

// Colours, fonts and radii mirror public/assets/tokens/{tokens.css,design-tokens.json}
// (the brief's palette). scripts/check_tokens.mjs fails if the three drift apart.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    screens: {
      // Phone (< md) / iPad portrait (md, 8 columns) / iPad landscape (xl, 12 columns).
      sm: "640px",
      md: "768px",
      xl: "1100px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        paper: {
          DEFAULT: "#F5F2EA",
          deep: "#ECE7DA",
        },
        ink: {
          DEFAULT: "#1B1A17",
          soft: "#55514A",
        },
        blue: "#3A52E8",
        mist: "#D9E0FF",
        sun: "#FFD23F",
        blush: "#FFC6D3",
        tomato: "#F2553D",
        mint: "#BFE3C8",
        white: "#FFFFFF",
      },
      fontFamily: {
        display: ['"Fraunces Variable"', "Georgia", "serif"],
        ui: ['"Instrument Sans Variable"', "system-ui", "sans-serif"],
        hand: ['"Gaegu"', '"Instrument Sans Variable"', "system-ui", "sans-serif"],
        mono: ['"DM Mono"', "ui-monospace", "monospace"],
        sans: ['"Instrument Sans Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        input: "var(--radius-input)",
        card: "var(--radius-card)",
        sheet: "var(--radius-sheet)",
        pill: "var(--radius-pill)",
      },
      boxShadow: {
        sticker: "var(--shadow-sticker)",
        "sticker-pressed": "var(--shadow-sticker-pressed)",
        paper: "var(--shadow-paper)",
      },
      minHeight: {
        tap: "var(--tap)",
      },
      minWidth: {
        tap: "var(--tap)",
      },
      padding: {
        safe: "env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)",
      },
    },
  },
  plugins: [],
};

export default config;
