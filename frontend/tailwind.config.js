import forms from '@tailwindcss/forms'
// INFINCODE: Royal Purple #21143D and Electric Violet #5140D9.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { brand: { DEFAULT: '#5140D9', dark: '#21143D', soft: '#EEEBFF', mid: '#8C80F0' } },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [forms],
}
