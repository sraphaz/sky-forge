import node from "@astrojs/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  server: { port: 4330 },
  // A origem é conferida em src/middleware.ts contra SKY_BASE_URL: atrás de um proxy, o host visto pelo Astro não é o público.
  security: { checkOrigin: false },
  vite: {
    build: { assetsInlineLimit: 0 },            // CSP sem script embutido
    ssr: { noExternal: ["@sky-forge/engine"] },
  },
});
