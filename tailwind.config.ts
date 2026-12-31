import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          charcoal: "#1C1C1C",
          cream: "#FFF5F0",
          "light-pink": "#FFE6EE",
          pink: "#FF4D8E",
          purple: "#6A4C94",
          teal: "#00B6C7",
          whatsapp: "#25D466",
        },
        muted: "#6B6461",
      },
      fontFamily: {
        display: ['"Baloo 2"', "cursive", "sans-serif"],
        body: ["Poppins", "sans-serif"],
      },
      boxShadow: {
        "comic-sm": "3px 3px 0 0 #1C1C1C",
        comic: "4px 4px 0 0 #1C1C1C",
        "comic-lg": "6px 6px 0 0 #1C1C1C",
        "comic-hover": "5px 5px 0 0 #1C1C1C",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0) rotate(0)" },
          "50%": { transform: "translateY(-10px) rotate(-2deg)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0) rotate(0)" },
          "50%": { transform: "translateY(-16px) rotate(2deg)" },
        },
        wiggle: {
          "0%, 100%": { transform: "rotate(-4deg)" },
          "50%": { transform: "rotate(4deg)" },
        },
        pop: {
          "0%": { transform: "scale(.85)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        float: "float 4s ease-in-out infinite",
        "float-slow": "float-slow 7s ease-in-out infinite",
        wiggle: "wiggle 3s ease-in-out infinite",
        pop: "pop .4s cubic-bezier(.2,.9,.3,1.4) both",
        marquee: "marquee 22s linear infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
