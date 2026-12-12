import forms from '@tailwindcss/forms'
/** @type {import('tailwindcss').Config} */
export default { content: ['./index.html', './src/**/*.{ts,tsx}'], theme: { extend: { colors: { brand: { DEFAULT: '#5140D9', dark: '#21143D', soft: '#EEEBFF' } }, fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] } } }, plugins: [forms] }
