/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { brand: { 600: "#b91c1c", 700: "#991b1b" } } } },
  plugins: [],
};
