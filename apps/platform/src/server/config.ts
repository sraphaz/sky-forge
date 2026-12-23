import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

function findRoot(): string {
  if (process.env.SKY_ROOT) return resolve(process.env.SKY_ROOT);
  for (let d = process.cwd(); ; d = dirname(d)) {
    if (existsSync(join(d, "sky.config.yaml")) && existsSync(join(d, "methodology"))) return d;
    if (d === dirname(d)) throw new Error("Raiz do Skyforge não encontrada. Defina SKY_ROOT.");
  }
}
const env = (k: string) => process.env[k]?.trim() || undefined;

export interface Config {
  root: string; mode: "demo" | "live"; baseUrl: string; dbPath: string; dataKey: Buffer;
  github: { appId?: string; slug?: string; privateKey?: string; clientId?: string; clientSecret?: string; webhookSecret?: string; token?: string };
  google: { clientId?: string; clientSecret?: string };
  ai: { key?: string; model?: string }; admins: Set<string>; billing: "sandbox";
  /** Só com um proxy próprio à frente que reescreve X-Real-IP. */
  trustProxy?: boolean;
}
export function loadConfig(): Config {
  const mode = env("SKY_MODE") === "live" ? "live" : "demo";
  const root = findRoot();
  const key = env("SKY_DATA_KEY");
  if (mode === "live" && !key) throw new Error("SKY_DATA_KEY é obrigatória em modo live.");
  const dataKey = key ? Buffer.from(key, "base64") : Buffer.alloc(32, 7);   // em demo não há dado real a proteger
  if (dataKey.length !== 32) throw new Error("SKY_DATA_KEY precisa ter 32 bytes em base64.");
  if (env("SKY_BILLING") && env("SKY_BILLING") !== "sandbox") throw new Error("Somente SKY_BILLING=sandbox está implementado.");
  const opt = <T extends Record<string, string | undefined>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as { [K in keyof T]?: string };
  return {
    root, mode, baseUrl: (env("SKY_BASE_URL") ?? "http://localhost:4330").replace(/\/$/, ""), dbPath: resolve(env("SKY_DB_PATH") ?? join(root, "apps/platform/.data/skyforge.db")), dataKey,
    github: opt({ appId: env("GITHUB_APP_ID"), slug: env("GITHUB_APP_SLUG"), privateKey: env("GITHUB_APP_PRIVATE_KEY")?.replace(/\\n/g, "\n"), clientId: env("GITHUB_CLIENT_ID"), clientSecret: env("GITHUB_CLIENT_SECRET"), webhookSecret: env("GITHUB_WEBHOOK_SECRET"), token: env("GITHUB_TOKEN") }),
    google: opt({ clientId: env("GOOGLE_CLIENT_ID"), clientSecret: env("GOOGLE_CLIENT_SECRET") }),
    ai: opt({ key: env("ANTHROPIC_API_KEY"), model: env("SKY_AI_MODEL") }), billing: "sandbox", trustProxy: env("SKY_TRUST_PROXY") === "1",
    admins: new Set((env("SKY_ADMIN_LOGINS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)),
  };
}
