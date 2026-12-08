/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Quicksand', 'Quicksand Fallback', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Le "primary" du design system pointe sur l'échelle teal du site
        // (600 = teal-700 pour garantir le contraste du texte blanc).
        primary: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          500: '#14b8a6',
          600: '#0f766e',
          700: '#115e59',
          900: '#042f2e',
        }
      }
    },
  },
  plugins: [],
}
