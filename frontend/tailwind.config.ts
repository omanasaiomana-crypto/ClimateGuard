import type { Config } from 'tailwindcss'

export default {
  content: [
    "./index.html",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Command Center surfaces
        'bg-0': 'var(--bg-0)',
        'bg-1': 'var(--bg-1)',
        'bg-2': 'var(--bg-2)',
        'bg-3': 'var(--bg-3)',
        line: {
          DEFAULT: 'var(--line)',
          strong: 'var(--line-strong)',
        },
        ink: {
          DEFAULT: 'var(--ink)',
          2: 'var(--ink-2)',
          3: 'var(--ink-3)',
          700: 'var(--ink)',
          500: 'var(--ink-2)',
        },
        lime: {
          DEFAULT: 'var(--lime)',
          ink: 'var(--lime-ink)',
          dim: 'var(--lime-dim)',
        },
        amber: {
          DEFAULT: 'var(--amber)',
          ink: 'var(--amber-ink)',
        },
        risk: {
          green: 'var(--risk-green)',
          yellow: 'var(--risk-yellow)',
          orange: 'var(--risk-orange)',
          red: 'var(--risk-red)',
          'red-bg': 'var(--risk-red-bg)',
        },
        map: {
          saturation: 'var(--map-saturation)',
          marginal: 'var(--map-marginal)',
          failed: 'var(--map-failed)',
          runout: 'var(--map-runout)',
        },
        // Backward compatibility mappings
        canvas: 'var(--canvas)',
        surface: 'var(--surface)',
        accent: {
          500: 'var(--accent-500)',
          600: 'var(--accent-600)',
        },
        teal: {
          600: 'var(--teal-600)',
        },
        navy: {
          950: 'var(--navy-950)',
          900: 'var(--navy-900)',
          800: 'var(--navy-800)',
          600: 'var(--navy-600)',
        },
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '3px',
        sm: '2px',
        md: '3px',
        lg: '4px',
        xl: '6px',
      },
      maxWidth: {
        content: '1440px',
      },
    },
  },
  plugins: [],
} satisfies Config
