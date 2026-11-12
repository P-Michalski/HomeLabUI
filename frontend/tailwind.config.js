/** @type {import('tailwindcss').Config} */
const plugin = require('tailwindcss/plugin');
const twColors = require('tailwindcss/colors');

// Every Tailwind colour family the templates use is read from a CSS variable, so the app themes can
// recolour hard-coded classes such as `bg-white`, `text-gray-500` or `bg-red-50`.
// Keep these maps in sync with src/app/core/models/theme/theme-css.ts.
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const NEUTRALS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const HUES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue',
  'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
// In dark mode neutrals turn around: gray-100 becomes the page, white becomes the card (gray-900 step)
// and gray-50 a slightly lighter header. Hues simply mirror, so text-red-600 reads as red-400.
const DARK_NEUTRAL = {50: 800, 100: 950, 200: 700, 300: 600, 400: 500, 500: 400, 600: 300, 700: 200, 800: 100, 900: 50, 950: 0};
const DARK_HUE = {50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 400, 700: 300, 800: 200, 900: 100, 950: 50};

const channels = hex => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const at = (family, step) => step === 0 ? '#ffffff' : twColors[family][step];

const lightVars = {'--hl-card': channels('#ffffff')};
const darkVars = {'--hl-card': channels(twColors.gray[900])};
for (const family of [...NEUTRALS, ...HUES]) {
  const darkMap = NEUTRALS.includes(family) ? DARK_NEUTRAL : DARK_HUE;
  for (const step of STEPS) {
    lightVars[`--hl-${family}-${step}`] = channels(at(family, step));
    darkVars[`--hl-${family}-${step}`] = channels(at(family, darkMap[step]));
  }
}

const variableColors = Object.fromEntries([...NEUTRALS, ...HUES].map(family => [family,
  Object.fromEntries(STEPS.map(step => [step, `rgb(var(--hl-${family}-${step}) / <alpha-value>)`]))]));

const radius = (name, fallback) => `var(--hl-radius-${name}, ${fallback})`;

module.exports = {
  content: ["./src/**/*.{html,ts}",],
  darkMode: 'class',
  theme: {
    extend: {
      colors: variableColors,
      // `bg-white` is the card colour; `text-white` and `border-white` stay white.
      backgroundColor: {white: 'rgb(var(--hl-card) / <alpha-value>)'},
      borderRadius: {
        sm: radius('sm', '0.125rem'),
        DEFAULT: radius('default', '0.25rem'),
        md: radius('md', '0.375rem'),
        lg: radius('lg', '0.5rem'),
        xl: radius('xl', '0.75rem'),
        '2xl': radius('2xl', '1rem'),
        '3xl': radius('3xl', '1.5rem'),
      },
      fontFamily: {
        sans: ['var(--hl-font-sans, ui-sans-serif)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [
    require('tailwindcss-primeui'),
    plugin(({addBase}) => addBase({':root': lightVars, ':root.dark': darkVars})),
  ],
}
