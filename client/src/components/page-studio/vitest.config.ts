import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../../../..");
export default defineConfig({
  root,
  resolve: {
    alias: {
      "@": path.join(root, "client/src"),
      "@shared": path.join(root, "shared"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["client/src/components/page-studio/**/*.test.ts"],
    maxWorkers: 1,
    minWorkers: 1,
  },
});
