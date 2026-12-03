/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        neuralix: {
          primary: '#2563EB',
          secondary: '#0EA5E9',
          navy: '#102A56',
          bg: '#F5F8FF',
          success: '#16A34A',
          warning: '#F59E0B',
          danger: '#EF4444',
        },
      },
      boxShadow: {
        soft: '0 4px 24px -4px rgba(16, 42, 86, 0.08)',
        glow: '0 8px 30px -6px rgba(37, 99, 235, 0.28)',
      },
    },
  },
  plugins: [],
};

