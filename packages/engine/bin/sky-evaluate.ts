#!/usr/bin/env node
// Avalia um diretório local com o mesmo motor da plataforma. Só lê; nada do projeto é executado.
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AnthropicProvider, Budget, Snapshot, assess, estimate, loadCommercial, loadMethodology, localFacts, readDirectory, usd, Project, classify } from "../src/index.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const { values, positionals } = parseArgs({ allowPositionals: true, options: { depth: { type: "string", default: "index" }, json: { type: "boolean", default: false }, lang: { type: "string", default: "pt" }, methodology: { type: "string" }, name: { type: "string" } } });
const target = resolve(positionals[0] ?? ".");
if (!existsSync(target) || !statSync(target).isDirectory()) { console.error(`Diretório não encontrado: ${target}`); process.exit(2); }
if (values.depth !== "index" && values.depth !== "deep") { console.error("--depth deve ser index ou deep"); process.exit(2); }
const lang = values.lang === "en" ? "en" : "pt";
const git = (...a: string[]) => { try { return execFileSync("git", ["-C", target, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };

const m = loadMethodology(root, values.methodology);
const all = readDirectory(target);
// Em um repositório git, só conta o que está versionado (ou prestes a ser): node_modules local não é do projeto.
const tracked = git("ls-files", "-z", "--cached", "--others", "--exclude-standard");
const keep = tracked ? new Set(tracked.split("\0")) : null;
const files = keep ? all.files.filter((f) => keep.has(f.path)) : all.files, { truncated } = all;
const snap = new Snapshot(localFacts(values.name ?? `local/${target.split(/[\\/]/).at(-1)}`, { pushedAt: git("log", "-1", "--format=%cI") || null }), git("rev-parse", "HEAD") || "sem-commit", files, truncated);
const c = loadCommercial(root);
const est = estimate(c, m, classify(new Project(snap), new Date()).sourceBytes, process.env.SKY_AI_MODEL);
const key = values.depth === "deep" ? process.env.ANTHROPIC_API_KEY : undefined;
const size = c.size_classes.find((s) => s.id === est.sizeClass)!;
const a = await assess(snap, { methodology: m, depth: values.depth, tokensInPerAgent: size.tokens_in_per_agent, tokensOutPerAgent: size.tokens_out_per_agent,
  ...(key ? { provider: new AnthropicProvider(key, est.model), budget: new Budget(est.model, est.maxUsd, (i, o) => usd(c, est.model, i, o)) } : {}) });
if (values.json) { console.log(JSON.stringify(a, null, 2)); process.exit(0); }
console.log(`${a.repository} @ ${a.commit.slice(0, 12)} · SAF ${m.version} · ${a.classification.kind} · ${a.classification.stage}`);
for (const d of a.dimensions) {
  const dim = m.dimensions.find((x) => x.id === d.dimension)!;
  console.log(`\n${d.dimension} ${dim.name[lang]}: ${d.score ?? "—"} (cobertura ${Math.round(d.coverage * 100)}%)`);
  for (const r of a.criteria.filter((x) => x.dimension === d.dimension)) console.log(`  ${r.criterionId} ${r.status === "scored" ? `${r.score}/4` : r.status === "not_applicable" ? "n/a" : "s/ev"}  ${r.rationale[lang]}`);
}
console.log(`\n${a.aggregate.eligible ? `Índice geral: ${a.aggregate.score}` : `Sem índice geral: ${a.aggregate.blockers.map((b) => b[lang]).join(" ")}`} Cobertura ${Math.round(a.aggregate.coverage * 100)}%.`);
