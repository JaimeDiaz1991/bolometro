// Builds only the spike islands into spikes/ssr/dist (git-ignored)
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: here,
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    manifest: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { main: `${here}islands/main.js` },
      output: { entryFileNames: "assets/[name].js", chunkFileNames: "assets/[name]-[hash].js" },
    },
  },
});
