import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    environmentMatchGlobs: [["tests/extension/**", "jsdom"]],
    coverage: {
      reporter: ["text", "html"]
    }
  }
});
