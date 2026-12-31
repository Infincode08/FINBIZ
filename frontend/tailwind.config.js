import forms from '@tailwindcss/forms'
// Shop app colours: blue for the title bar and things you can tap, green for money received, red for money due.
// `slate` is the neutral scale, tinted towards the blue. admin/tailwind.config.js uses the same values.
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#0B55C4', dark: '#0A2550', soft: '#E7F0FD', tint: '#A9C8F5' },
        slate: {
          50: '#F7F9FC',
          100: '#EEF2F8',
          200: '#DEE5EF',
          300: '#C2CDDC',
          400: '#7F8DA3',
          500: '#56647B',
          600: '#435068',
          700: '#313D54',
          800: '#1F2B42',
          900: '#101B30',
        },
      },
      fontFamily: { sans: ['"Anek Latin Variable"', '"Anek Devanagari Variable"', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [forms],
}
