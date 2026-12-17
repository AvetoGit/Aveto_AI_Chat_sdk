import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag === "ai-chatbot-widget",
        },
      },
    }),
  ],
  server: {
    port: 5174,
  },
});
