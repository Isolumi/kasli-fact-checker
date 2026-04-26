import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const extensionRoot = dirname(fileURLToPath(import.meta.url));
const extensionOutDir = "../../dist/extension";

const browserBundleEntries = {
  content: {
    entryName: "contentScript",
    globalName: "KasliContentScript"
  },
  bridge: {
    entryName: "pageBridge",
    globalName: "KasliPageBridge"
  }
} as const;

type BrowserBundleMode = keyof typeof browserBundleEntries;

function isBrowserBundleMode(mode: string): mode is BrowserBundleMode {
  return mode === "content" || mode === "bridge";
}

export default defineConfig(({ mode }) => {
  if (isBrowserBundleMode(mode)) {
    const entry = browserBundleEntries[mode];

    return {
      root: extensionRoot,
      publicDir: false,
      build: {
        outDir: extensionOutDir,
        emptyOutDir: false,
        lib: {
          entry: resolve(extensionRoot, `${entry.entryName}.ts`),
          name: entry.globalName,
          formats: ["iife"],
          fileName: () => `${entry.entryName}.js`
        },
        rollupOptions: {
          output: {
            inlineDynamicImports: true
          }
        }
      }
    };
  }

  return {
    root: extensionRoot,
    publicDir: "public",
    build: {
      outDir: extensionOutDir,
      emptyOutDir: true,
      rollupOptions: {
        input: {
          serviceWorker: resolve(extensionRoot, "serviceWorker.ts"),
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
  };
});
