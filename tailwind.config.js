/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        olive: { DEFAULT: "#354C35", dark: "#263826", soft: "#E1EBDD" },
        beige: { DEFAULT: "#D7C5A3", soft: "#EDE5D3" },
        terra: { DEFAULT: "#A66A3F", dark: "#8A5430" },
        ivory: "#F5F0E5",
        brown: { DEFAULT: "#292820", soft: "#5E5A4C" },
        line: "#DCD2BB",
        ok: "#3E6B45", warn: "#8A5F0F", err: "#9B3A2E",
      },
      fontFamily: {
        serif: ['"Fraunces Variable"', '"Fraunces Fallback"', "Georgia", "serif"],
        sans: ['"Source Sans 3 Variable"', '"Source Sans Fallback"', "system-ui", "sans-serif"],
        arhead: ['"Noto Naskh Arabic"', "serif"],
        arsans: ['"IBM Plex Sans Arabic"', "system-ui", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(41,40,32,.08), 0 6px 18px rgba(41,40,32,.07)" },
      keyframes: {
        rise: { from: { opacity: 0, transform: "translateY(8px)" }, to: { opacity: 1, transform: "none" } },
        // Apparition de page : opacité SEULEMENT. Un transform (même "none" retenu par fill-mode) sur <main>
        // crée un bloc conteneur qui piège les descendants position:fixed (barre d'achat, tiroirs).
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
      },
      animation: { rise: "rise .35s ease-out both", fade: "fade .3s ease-out both" },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
