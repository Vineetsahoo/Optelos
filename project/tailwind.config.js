/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"IBM Plex Sans"', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        void: '#0B0B0C',
        surface: '#141416',
        raised: '#1E1E21',
        line: 'rgba(255,255,255,0.10)',
        fg: '#F2EFE9',
        muted: '#A3A099',
        ember: { DEFAULT: '#FF5B1F', 600: '#E04A10', 300: '#FF8A57' },
        butter: '#F3EBB5',
        mint: '#6FE3B0',
        warn: '#FFB454',
        risk: '#FF7468',
      },
      transitionTimingFunction: { out: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    },
  },
  plugins: [],
};
