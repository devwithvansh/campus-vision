/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cv: {
          bg: 'var(--cv-bg)',
          surface: 'var(--cv-surface)',
          surface2: 'var(--cv-surface-2)',
          elevated: 'var(--cv-elevated)',
          tile: 'var(--cv-tile)',
          border: 'var(--cv-border)',
          'border-subtle': 'var(--cv-border-subtle)',
          text: 'var(--cv-text)',
          'text-secondary': 'var(--cv-text-secondary)',
          muted: 'var(--cv-muted)',
          accent: 'var(--cv-accent)',
          'accent-hover': 'var(--cv-accent-hover)',
          online: 'var(--cv-online)',
          offline: 'var(--cv-offline)',
          warning: 'var(--cv-warning)',
          connecting: 'var(--cv-connecting)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
