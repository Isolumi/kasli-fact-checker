import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const extensionRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: extensionRoot,
  publicDir: "public",
  build: {
    outDir: "../../dist/extension",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        serviceWorker: resolve(extensionRoot, "serviceWorker.ts"),
        contentScript: resolve(extensionRoot, "contentScript.ts"),
        pageBridge: resolve(extensionRoot, "pageBridge.ts"),
        popup: resolve(extensionRoot, "popup.html"),
        sidepanel: resolve(extensionRoot, "sidepanel.html")
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    }
  }
});
