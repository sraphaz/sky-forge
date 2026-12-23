import { fileURLToPath } from "node:url";
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const MAP = { "node:crypto": here("./crypto.ts"), "node:path": here("./path.ts"), "node:fs": here("./unavailable.ts"), "node:zlib": here("./unavailable.ts") };
/** Troca módulos do Node só dentro do motor; o restante do site continua usando os originais. */
export const engineInBrowser = (yamlEntry) => ({
  name: "skyforge-engine-browser", enforce: "pre",
  resolveId(id, importer) {
    if (!importer?.replace(/\\/g, "/").includes("/packages/engine/src/")) return null;
    return MAP[id] ?? (id === "yaml" ? yamlEntry : null);
  },
});
