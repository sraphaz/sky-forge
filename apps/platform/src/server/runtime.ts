import { join } from "node:path";
import { AnthropicProvider, loadCommercial, loadMethodology, loadProgression } from "@sky-forge/engine";
import { Billing, SandboxProvider } from "./billing.ts";
import { loadConfig, type Config } from "./config.ts";
import { audit, type Ctx } from "./context.ts";
import { hmac } from "./crypto.ts";
import { Db } from "./db.ts";
import { DemoGitHub } from "./demo.ts";
import { GitHubClient, type GitHubSource } from "./github.ts";
import { GoogleClient } from "./google.ts";
import { osv } from "./osv.ts";
import { Worker } from "./runs.ts";

export function createContext(cfg: Config, over: Partial<Pick<Ctx, "gh" | "google" | "model" | "vulnerabilities">> = {}): Ctx {
  const db = new Db(cfg.dbPath, join(cfg.root, "apps/platform/migrations"));
  // Um banco de demonstração nunca vira produção, nem o contrário: evita dado fictício com aparência de real.
  db.raw.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const mode = db.get("SELECT value FROM meta WHERE key = 'mode'")?.value;
  if (mode && mode !== cfg.mode) throw new Error(`Este banco foi criado em modo ${mode}. Use outro SKY_DB_PATH para o modo ${cfg.mode}.`);
  if (!mode) db.run("INSERT INTO meta VALUES ('mode', ?)", cfg.mode);
  const commercial = loadCommercial(cfg.root);
  const provider = new SandboxProvider(hmac(cfg.dataKey, "sandbox-webhook"));
  const gh: GitHubSource = over.gh ?? (cfg.mode === "demo" ? new DemoGitHub() : new GitHubClient(db, cfg.github));
  return {
    cfg, db, gh, google: over.google ?? new GoogleClient(cfg.google), commercial, provider, methodology: loadMethodology(cfg.root), progression: loadProgression(cfg.root),
    billing: new Billing(db, commercial, provider, (...a) => audit(db, ...a)),
    model: over.model !== undefined ? over.model : cfg.mode === "live" && cfg.ai.key ? new AnthropicProvider(cfg.ai.key, cfg.ai.model ?? commercial.ai.default_model) : null,
    vulnerabilities: over.vulnerabilities !== undefined ? over.vulnerabilities : cfg.mode === "live" ? osv : null,
  };
}
const g = globalThis as { __skyforge?: { ctx: Ctx; worker: Worker } };
export function runtime() {
  if (!g.__skyforge) {
    const ctx = createContext(loadConfig());
    const worker = new Worker(ctx);
    worker.start();
    g.__skyforge = { ctx, worker };
  }
  return g.__skyforge;
}
