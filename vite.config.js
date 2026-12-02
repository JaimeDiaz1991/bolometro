// Build del front: web/ -> dist/ (lo sirve el Worker como assets).
import { defineConfig } from "vite";

export default defineConfig({
  root: "web",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
