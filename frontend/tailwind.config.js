import forms from '@tailwindcss/forms'
// INFINCODE: Royal Purple #21143D is ink and header; Electric Violet #5140D9 is only for things you can tap.
// `slate` is the neutral scale, tinted towards the brand purple. admin/tailwind.config.js uses the same values.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#5140D9', dark: '#21143D', soft: '#EEECFB', tint: '#B9B1F0' },
        slate: { 50: '#F8F7FA', 100: '#F1EFF5', 200: '#E3E0EA', 300: '#CBC6D6', 400: '#8C859C', 500: '#655D78', 600: '#514966', 700: '#3E3555', 800: '#2F2447', 900: '#21143D' },
      },
      fontFamily: { sans: ['"Anek Latin Variable"', '"Anek Devanagari Variable"', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [forms],
}
