import forms from '@tailwindcss/forms'
// INFINCODE: Royal Purple #21143D and Electric Violet #5140D9.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { brand: { DEFAULT: '#5140D9', dark: '#21143D', soft: '#EEEBFF', mid: '#8C80F0', deep: '#3A1F7A' }, gold: { DEFAULT: '#C9A24B', soft: '#FBF3DD' } },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'], display: ['Poppins', 'Inter', 'sans-serif'] },
      boxShadow: { soft: '0 10px 28px -14px rgba(33,20,61,.28)', float: '0 12px 32px -8px rgba(33,20,61,.35)', glow: '0 10px 24px -8px rgba(81,64,217,.55)' },
    },
  },
  plugins: [forms],
}
