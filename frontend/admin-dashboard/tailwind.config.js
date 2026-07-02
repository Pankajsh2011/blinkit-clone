export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: { forest: { DEFAULT: "#0F3D2E", light: "#175A44" }, mango: "#F4A100", cream: "#FAFAF7", ink: "#1C1C1C", danger: "#C0362C" },
      fontFamily: { display: ["'Space Grotesk'", "sans-serif"], body: ["'Inter'", "sans-serif"] },
    },
  },
  plugins: [],
}
