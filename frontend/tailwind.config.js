/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0B1D33",
          800: "#0F2744",
          700: "#16365D",
          600: "#1E497D",
        },
        emerald: {
          accent: "#15803D",
        },
      },
    },
  },
  plugins: [],
};
