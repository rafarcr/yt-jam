/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Outfit", "system-ui", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
      },
      colors: {
        ink: {
          950: "#07070b",
          900: "#0b0b10",
          800: "#14141c",
          700: "#1d1d28",
        },
        copper: {
          300: "#f0c9a0",
          400: "#e0a36a",
          500: "#c9844a",
        },
      },
      boxShadow: {
        glow: "0 0 40px rgba(224, 163, 106, 0.18)",
      },
    },
  },
  plugins: [],
};
