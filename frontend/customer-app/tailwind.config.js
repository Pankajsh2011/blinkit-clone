export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: "#0F3D2E", light: "#175A44", dark: "#0A2B20" },
        mango: { DEFAULT: "#F4A100", dark: "#D68C00" },
        cream: "#FAFAF7",
        ink: "#1C1C1C",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
      },
      borderRadius: { xl2: "1.25rem" },
    },
  },
  plugins: [],
}
