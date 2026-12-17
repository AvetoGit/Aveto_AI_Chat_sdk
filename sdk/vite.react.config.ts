import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Optional React entry point. React/ReactDOM are external so the host
// application's React instance is reused (peer dependencies).
export default defineConfig({
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: "src/react.tsx",
      formats: ["es"],
      fileName: () => "react.es.js",
    },
    emptyOutDir: false,
    sourcemap: true,
    minify: "esbuild",
    target: "es2019",
    rollupOptions: {
      external: ["react", "react-dom", "react-dom/client", "react/jsx-runtime"],
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
