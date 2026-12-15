export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: { forest: { DEFAULT: "rgb(var(--forest) / <alpha-value>)", light: "rgb(var(--forest-light) / <alpha-value>)" }, mango: "rgb(var(--mango) / <alpha-value>)", cream: "rgb(var(--cream) / <alpha-value>)", ink: "rgb(var(--ink) / <alpha-value>)", danger: "#C0362C" },
      fontFamily: { display: ["'Space Grotesk'", "sans-serif"], body: ["'Inter'", "sans-serif"] },
    },
  },
  plugins: [],
}
