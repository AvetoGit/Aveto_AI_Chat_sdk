import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: "src/index.ts",
      name: "ChatbotWidget",
      formats: ["es", "iife"],
      fileName: (format) => (format === "iife" ? "chatbot-widget.iife.js" : "chatbot-widget.es.js"),
    },
    emptyOutDir: true,
    sourcemap: true,
    minify: "esbuild",
    target: "es2019",
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        exports: "named",
      },
    },
  },
});
