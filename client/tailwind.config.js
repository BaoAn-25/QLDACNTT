/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        espresso: {
          50: '#faf6f0',
          100: '#efe7dc',
          200: '#e2d3c1',
          300: '#cbb297',
          400: '#b38a67',
          500: '#9e6b43',
          600: '#825132',
          700: '#6b3e26',
          800: '#4a2511',
          900: '#2d1509',
        },
        caramel: {
          500: '#d97706',
          600: '#b45309',
        },
      },
    },
  },
  plugins: [],
};
