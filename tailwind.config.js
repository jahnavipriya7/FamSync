/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        bgsecondary: 'var(--bg-secondary)',
        surface: 'var(--surface)',
        elevated: 'var(--elevated)',
        subtle: 'var(--subtle)',
        hoverbg: 'var(--hover)',
        line: 'var(--line)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        faint: 'var(--faint)',
        accent: {
          DEFAULT: 'var(--accent)',
          secondary: 'var(--accent-secondary)',
          soft: 'var(--accent-soft)',
          text: 'var(--accent-text)',
        },
        blueaccent: {
          DEFAULT: 'var(--blue-accent)',
          soft: 'var(--blue-soft)',
        },
        amberaccent: {
          DEFAULT: 'var(--amber-accent)',
          soft: 'var(--amber-soft)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          soft: 'var(--danger-soft)',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Text',
          'SF Pro Display',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        panel: '0 1px 3px rgba(0, 0, 0, 0.04), 0 8px 24px -12px rgba(0, 0, 0, 0.08)',
        modal: '0 24px 60px -12px rgba(0, 0, 0, 0.22)',
      },
    },
  },
  plugins: [],
};
