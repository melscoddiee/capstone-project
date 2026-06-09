/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'brand-teal': '#2A7C88',
        'brand-dark': '#1a4f57',
      },
      fontFamily: {
      sans: ['Poppins', 'Roboto', 'sans-serif'],
    },
    },
  },
  plugins: [],
}
