import type { Config } from "tailwindcss";

export default {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ['var(--font-heading)', 'Georgia', 'serif'],
        body: ['var(--font-body)', 'sans-serif'],
      },
      // Brand tokens are CSS variables (app/globals.css) so the shop and the
      // admin can carry different values under the same names.
      colors: {
        // The storefront system (Part 2 of the redesign brief).
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        studio: 'rgb(var(--c-studio) / <alpha-value>)',
        espresso: 'rgb(var(--c-espresso) / <alpha-value>)',
        stone: 'rgb(var(--c-stone) / <alpha-value>)',
        hairline: 'rgb(var(--c-hairline) / <alpha-value>)',
        // Section tones, from the shelf: cocoa, butter, pandan leaf.
        cocoa: 'rgb(var(--c-cocoa) / <alpha-value>)',
        butter: 'rgb(var(--c-butter) / <alpha-value>)',
        pandan: 'rgb(var(--c-pandan) / <alpha-value>)',
        caramel: 'rgb(var(--c-caramel) / <alpha-value>)',
        // Older names, still used by checkout, order and admin screens. On
        // the shop they resolve to the same values as the tokens above.
        paper: 'rgb(var(--c-paper) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        sand: 'rgb(var(--c-sand) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        clay: 'rgb(var(--c-clay) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
      },
      fontSize: {
        // One scale for the shop: display sizes tighten as they grow.
        'display-xl': ['3.25rem', { lineHeight: '1.02', letterSpacing: '-0.025em' }],
        'display-lg': ['2.5rem', { lineHeight: '1.05', letterSpacing: '-0.02em' }],
        'display-md': ['1.875rem', { lineHeight: '1.12', letterSpacing: '-0.015em' }],
        'display-sm': ['1.5rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
      },
      maxWidth: {
        shop: '72rem',
      },
    },
  },
  plugins: [],
} satisfies Config;
