/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },
  server: {
    port: 5175,
    strictPort: true
  },
  resolve: {
    alias: {
      "@harper-assets": path.resolve(__dirname, "node_modules/harper.js/dist"),
      "@core": path.resolve(__dirname, "src/core"),
      "@llm": path.resolve(__dirname, "src/llm"),
      "@persistence": path.resolve(__dirname, "src/persistence"),
      "@ui": path.resolve(__dirname, "src/ui")
    }
  },
  test: {
    environment: "node",
    globals: true,
    // e2e/ belongs to Playwright (npm run test:e2e), not vitest.
    exclude: [...configDefaults.exclude, "e2e/**"]
  }
});
