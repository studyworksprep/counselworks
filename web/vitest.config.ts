import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
  resolve: {
    alias: {
      // Unit tests run the server query layer outside Next's React Server
      // Components resolver. Use the marker package's own server entry.
      "server-only": path.resolve(__dirname, "./node_modules/server-only/empty.js"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
