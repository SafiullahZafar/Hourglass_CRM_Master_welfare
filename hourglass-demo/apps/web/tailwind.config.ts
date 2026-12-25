import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#142B42",
        teal: "#006D68",
        offwhite: "#F6F8FA",
      },
      spacing: {
        gutter: "24px",
      },
    },
  },
  plugins: [],
} satisfies Config;
