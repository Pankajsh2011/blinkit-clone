export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: "rgb(var(--forest) / <alpha-value>)", light: "rgb(var(--forest-light) / <alpha-value>)", dark: "rgb(var(--forest-dark) / <alpha-value>)" },
        mango: { DEFAULT: "rgb(var(--mango) / <alpha-value>)", dark: "#D68C00" },
        cream: "rgb(var(--cream) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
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
