// Tests en Node por defecto; los del DOM declaran `// @vitest-environment happy-dom`.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    root: ".",
    environment: "node",
    include: ["tests-js/**/*.test.js"],
  },
});
