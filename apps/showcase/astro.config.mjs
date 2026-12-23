import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";
import { engineInBrowser } from "../../packages/engine/browser/vite-plugin.mjs";
import skyLocalApi from "./integrations/sky-local-api.mjs";

export default defineConfig({
  site: "https://sraphaz.github.io",
  base: "/sky-forge",
  srcDir: "src",
  outDir: "dist",
  // Endpoints de decisão só existem no dev server; o build estático não muda.
  integrations: [skyLocalApi()],
  vite: (() => {
    // O motor roda no navegador do visitante: o site continua estático.
    const engine = () => engineInBrowser(fileURLToPath(new URL("./node_modules/yaml/browser/index.js", import.meta.url)));
    return { plugins: [engine()], worker: { format: "es", plugins: () => [engine()] }, server: { fs: { allow: ["../.."] } } };
  })(),
  server: {
    port: 4321,
    strictPort: true,
  },
});
