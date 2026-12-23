#!/usr/bin/env node
// Do link ao relatório, para vender sem plataforma: baixa um repositório público, analisa com IA e grava o que se manda ao cliente.
// Uso: ANTHROPIC_API_KEY=… node packages/engine/bin/sky-relatorio.ts https://github.com/dono/projeto [--lang en] [--sem-ia]
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AnthropicProvider, Budget, Project, Snapshot, assess, classify, estimate, loadCommercial, loadMethodology, plan, readDirectory, reportHtml, usd } from "../src/index.ts";
import { createOsvSource, loadPublicGitHubFacts, semanticReadFailed } from "../src/manual-report.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { lang: { type: "string", default: "pt" }, out: { type: "string" }, "sem-ia": { type: "boolean", default: false } } });
const stop = (m: string): never => { console.error(m); process.exit(2); };
const [, owner, repo] = /^(?:https:\/\/github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(positionals[0] ?? "") ?? stop("Informe o link de um repositório público do GitHub.");
const key = process.env.ANTHROPIC_API_KEY, ai = !v["sem-ia"], lang = v.lang === "en" ? "en" : "pt";
const ghToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (ai && !key) stop("Defina ANTHROPIC_API_KEY, ou use --sem-ia para ver um exemplo sem a leitura por IA.");
const m = loadMethodology(root), c = loadCommercial(root), tmp = mkdtempSync(join(tmpdir(), "sky-"));
let failed = false;
try {
  // Projeto de terceiros: nada é executado, links simbólicos viram texto e nenhuma credencial local é usada.
  const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300_000, env: { PATH: process.env.PATH, HOME: tmp, HTTPS_PROXY: process.env.HTTPS_PROXY, GIT_SSL_CAINFO: process.env.GIT_SSL_CAINFO, GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_LFS_SKIP_SMUDGE: "1" } }).trim();
  const dir = join(tmp, "repo");
  try { git("-c", "core.symlinks=false", "clone", "--quiet", "--depth", "1", "--no-tags", `https://github.com/${owner}/${repo}.git`, dir); } catch { stop2(`Não consegui baixar ${owner}/${repo}. Confira se o link existe e se o projeto é público.`); }
  const facts = await loadPublicGitHubFacts(`${owner}/${repo}`, ghToken);
  if (!facts.pushedAt) facts.pushedAt = git("-C", dir, "log", "-1", "--format=%cI") || null;
  const all = readDirectory(dir), snap = new Snapshot(facts, git("-C", dir, "rev-parse", "HEAD"), all.files, all.truncated);
  const est = estimate(c, m, classify(new Project(snap), new Date()).sourceBytes, process.env.SKY_AI_MODEL), size = c.size_classes.find((s) => s.id === est.sizeClass)!;
  if (ai) console.log(`Analisando ${owner}/${repo}. Gasto máximo: US$ ${est.maxUsd.toFixed(2)}.`);
  const a = await assess(snap, { methodology: m, depth: "deep", tokensInPerAgent: size.tokens_in_per_agent, tokensOutPerAgent: size.tokens_out_per_agent,
    vulnerabilities: createOsvSource(), ...(ai ? { provider: new AnthropicProvider(key!, est.model), budget: new Budget(est.model, est.maxUsd, (i, o) => usd(c, est.model, i, o)) } : {}) });
  const out = resolve(v.out ?? join(root, "outputs/relatorios", `${owner}-${repo}-${a.commit.slice(0, 8)}`)); mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "relatorio.html"), reportHtml(a, m, lang)); writeFileSync(join(out, "PLANO.md"), plan(a, m, lang, false)); writeFileSync(join(out, "dados.json"), JSON.stringify(a, null, 2));
  console.log(`Pronto em ${out}\nMande relatorio.html e PLANO.md.${ai ? ` Gasto: US$ ${a.usage.usd.toFixed(3)}.` : ""}`);
  if (ai && semanticReadFailed(a.criteria, m)) { failed = true; console.error("Atenção: a leitura por IA não deu nenhuma nota. Não entregue este relatório; confira a chave e tente de novo."); }
} catch (e) { failed = true; console.error(e instanceof Error ? e.message : e); } finally { rmSync(tmp, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
function stop2(m: string): never { throw new Error(m); }
