/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: '#1F4D3A', dark: '#153828', soft: '#2E6B52', mist: '#E6EFE9' },
        ivory: { DEFAULT: '#FAF6EC', deep: '#F1EADA' },
        gold: { DEFAULT: '#B8975A', dark: '#8F7240', soft: '#EFE4CB' },
        charcoal: { DEFAULT: '#2B2B2B', soft: '#5B5B57' },
      },
      fontFamily: { sans: ['Inter', 'Hind Siliguri', 'Noto Sans Bengali', 'system-ui', 'sans-serif'], bn: ['Hind Siliguri', 'Noto Sans Bengali', 'Inter', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(31,77,58,.06), 0 6px 20px rgba(31,77,58,.06)' },
    },
  },
  plugins: [],
};
