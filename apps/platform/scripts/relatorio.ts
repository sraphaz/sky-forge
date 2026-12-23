// Do link ao relatório, para vender sem hospedar a plataforma.
// Uso, na raiz do repositório: ANTHROPIC_API_KEY=… node apps/platform/scripts/relatorio.ts https://github.com/dono/projeto [--lang en] [--sem-ia]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadCommercial, loadMethodology } from "@sky-forge/engine";
import { Db } from "../src/server/db.ts";
import { GitHubClient, parseTarget } from "../src/server/github.ts";
import { osv } from "../src/server/osv.ts";
import { AnthropicProvider, deliver } from "../src/server/relatorio.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { lang: { type: "string", default: "pt" }, out: { type: "string" }, "sem-ia": { type: "boolean", default: false } } });
const stop = (m: string): never => { console.error(m); process.exit(2); };
const repo = parseTarget(positionals[0] ?? "")?.repo ?? stop("Informe o link de um projeto público do GitHub.");
const key = process.env.ANTHROPIC_API_KEY, ai = !v["sem-ia"], c = loadCommercial(root);
if (ai && !key) stop("Defina ANTHROPIC_API_KEY, ou use --sem-ia para ver um exemplo sem a leitura por IA.");
const gh = new GitHubClient(new Db(":memory:", join(root, "apps/platform/migrations")), process.env.GITHUB_TOKEN ? { token: process.env.GITHUB_TOKEN } : {});
try {
  const r = await deliver(gh, repo, { methodology: loadMethodology(root), commercial: c, lang: v.lang === "en" ? "en" : "pt", vulnerabilities: osv,
    ...(ai ? { provider: new AnthropicProvider(key as string, process.env.SKY_AI_MODEL || c.ai.default_model) } : {}), onEstimate: (n) => console.log(`Analisando ${repo}. Gasto máximo: US$ ${n.toFixed(2)}.`) });
  const a = r.assessment, out = resolve(v.out ?? join(root, "outputs/relatorios", `${repo.replace("/", "-")}-${a.commit.slice(0, 8)}`)); mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "relatorio.html"), r.html); writeFileSync(join(out, "PLANO.md"), r.plan); writeFileSync(join(out, "dados.json"), JSON.stringify(a, null, 2));
  console.log(`Arquivos em ${out}${ai ? `\nGasto: US$ ${a.usage.usd.toFixed(3)}.` : ""}`);
  if (r.ready) console.log("Pronto. Leia, confira e mande relatorio.html e PLANO.md.");
  else { console.log(ai ? "Não entregue este relatório: a leitura por IA falhou ou ficou incompleta. Confira a chave e o saldo, e rode de novo." : "Este é só um exemplo, sem a leitura por IA. Não entregue a um cliente."); if (ai) process.exitCode = 1; }
} catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }
