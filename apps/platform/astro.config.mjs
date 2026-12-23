import node from "@astrojs/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  server: { port: 4330 },
  security: { checkOrigin: true },              // recusa POST de outra origem
  vite: {
    build: { assetsInlineLimit: 0 },            // CSP sem script embutido
    ssr: { noExternal: ["@sky-forge/engine"] },
  },
});
