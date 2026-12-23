#!/usr/bin/env node
// Prova da leitura por IA antes de vender: mesmas entradas, várias vezes. Mede custo, variação e citações, e grava os relatórios para outras pessoas lerem.
// Uso: ANTHROPIC_API_KEY=… node packages/engine/bin/sky-validate-ai.ts ../projeto-a ../projeto-b --runs 3 --max-usd 5 --go
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AnthropicProvider, Budget, Project, Snapshot, assess, classify, estimate, loadCommercial, loadMethodology, localFacts, readDirectory, usd } from "../src/index.ts";
import { summarize, type Run } from "../src/validation.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { runs: { type: "string", default: "3" }, "max-usd": { type: "string", default: "5" }, out: { type: "string" }, go: { type: "boolean", default: false } } });
const stop = (m: string): never => { console.error(m); process.exit(2); };
const runs = Number(v.runs), cap = Number(v["max-usd"]);
if (!positionals.length) stop("Informe uma ou mais pastas de projeto.");
if (!Number.isInteger(runs) || runs < 1 || runs > 10 || !(cap > 0)) stop("--runs vai de 1 a 10, e --max-usd precisa ser maior que zero.");
const m = loadMethodology(root), c = loadCommercial(root), model = process.env.SKY_AI_MODEL || c.ai.default_model;
const targets = positionals.map((p) => {
  const dir = resolve(p); if (!existsSync(dir) || !statSync(dir).isDirectory()) stop(`Pasta não encontrada: ${dir}`);
  const git = (...a: string[]) => { try { return execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
  const all = readDirectory(dir), tracked = git("ls-files", "-z"), keep = tracked ? new Set(tracked.split("\0")) : null;
  const snap = new Snapshot(localFacts(`local/${basename(dir)}`, { pushedAt: git("log", "-1", "--format=%cI") || null }), git("rev-parse", "HEAD") || "sem-commit", keep ? all.files.filter((f) => keep.has(f.path)) : all.files, all.truncated);
  return { name: basename(dir), snap, est: estimate(c, m, classify(new Project(snap), new Date()).sourceBytes, model) };
});
const worst = targets.reduce((s, t) => s + t.est.maxUsd * runs, 0);
console.log(`${targets.length} projeto(s), ${runs} leitura(s) cada, modelo ${model}. Gasto máximo: US$ ${worst.toFixed(2)}.`);
for (const t of targets) console.log(`  ${t.name}: até US$ ${t.est.maxUsd.toFixed(2)} por leitura`);
console.log("Trechos do código destes projetos serão enviados à Anthropic. Segredos reconhecidos são cobertos antes.");
if (worst > cap) stop(`Passa do limite de US$ ${cap.toFixed(2)}. Reduza --runs ou aumente --max-usd.`);
if (!v.go) { console.log("Nada foi enviado. Repita com --go para começar."); process.exit(0); }
const key = process.env.ANTHROPIC_API_KEY || stop("Defina ANTHROPIC_API_KEY no terminal. Não grave a chave em arquivo do projeto.");

const out = resolve(v.out ?? join(root, "outputs/validacao-ia", new Date().toISOString().slice(0, 16).replace(":", "h"))); mkdirSync(out, { recursive: true });
const done: Run[] = [];
for (const t of targets) for (let i = 1; i <= runs; i++) {
  const size = c.size_classes.find((s) => s.id === t.est.sizeClass)!, budget = new Budget(model, t.est.maxUsd, (a, b) => usd(c, model, a, b)), t0 = Date.now();
  const a = await assess(t.snap, { methodology: m, depth: "deep", tokensInPerAgent: size.tokens_in_per_agent, tokensOutPerAgent: size.tokens_out_per_agent, provider: new AnthropicProvider(key as string, model), budget });
  done.push({ project: t.name, usd: a.usage.usd, seconds: (Date.now() - t0) / 1000, assessment: a });
  writeFileSync(join(out, `${t.name}-${i}.json`), JSON.stringify(a, null, 2));
  console.log(`${t.name} ${i}/${runs}: US$ ${a.usage.usd.toFixed(3)}, ${Math.round((Date.now() - t0) / 1000)} s`);
}
const report = summarize(done, m, c.fx.usd_brl, model);
writeFileSync(join(out, "RESUMO.md"), report.markdown);
console.log(`\n${report.markdown}\nArquivos em ${out}`);
process.exit(report.ok ? 0 : 1);
