import type { Config } from 'tailwindcss';

// Identidad Vittoria CrossFit: azul marino profundo (tarjetas tipo app) + amarillo de la marca.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070b14', // fondo de página
          900: '#0b1120', // barra lateral
          850: '#0f1626', // superficie de tarjetas (también superficie de gráficas)
          800: '#151f33', // tarjeta elevada / inputs
          700: '#1f2a40', // bordes / líneas de cuadrícula
          600: '#2b3854', // ejes / separadores fuertes
          500: '#3b4a68',
        },
        brand: {
          DEFAULT: '#ffc21a',
          300: '#ffd65c',
          600: '#e6ab00',
          900: '#3a2c05',
        },
        status: {
          good: '#0aac23',
          goodText: '#53c556',
          warning: '#fbb315',
          serious: '#f18a59',
          critical: '#dc3c3d',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['var(--font-oswald)', 'var(--font-inter)', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.04) inset, 0 8px 24px rgba(0,0,0,0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
