import forms from "@tailwindcss/forms";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Plus Jakarta Sans"', '"Inter"', "ui-sans-serif", "system-ui", "sans-serif"]
      },
      colors: {
        canvas: "#080D19",
        surface: {
          DEFAULT: "#0F1629",
          elevated: "#151E35",
          input: "#0B1120"
        },
        brand: {
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8"
        }
      },
      boxShadow: {
        panel: "0 20px 50px -15px rgba(0, 0, 0, 0.55)",
        card: "0 4px 20px -4px rgba(0, 0, 0, 0.4)",
        glow: "0 0 32px -8px rgba(59, 130, 246, 0.35)"
      }
    }
  },
  plugins: [forms]
};
