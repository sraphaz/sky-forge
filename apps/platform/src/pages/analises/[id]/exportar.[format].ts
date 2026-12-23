import type { APIRoute } from "astro";
import type { Assessment, Lang, Methodology } from "@sky-forge/engine";
import { notFound } from "../../../server/errors.ts";
import { getRun, reportOf } from "../../../server/runs.ts";

export const GET: APIRoute = ({ params, locals: { ctx, viewer, lang } }) => {
  const run = getRun(ctx, params.id!, viewer), a = reportOf(ctx, run);
  if (!a || !["md", "json", "plano"].includes(params.format!)) throw notFound();
  const demo = ctx.cfg.mode === "demo";
  const name = `skyforge-${run.full_name.replace(/[^\w.-]/g, "-")}-${run.commit_sha.slice(0, 8)}.${params.format === "plano" ? "plano.md" : params.format}`;
  const body = params.format === "json" ? JSON.stringify({ ...(demo ? { demonstration: true } : {}), ...a }, null, 2) : params.format === "plano" ? plan(a, ctx.methodology, lang, demo) : markdown(a, ctx.methodology, lang, demo);
  return new Response(body, { headers: { "content-type": params.format === "json" ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${name}"` } });
};
/** Texto do repositório vira literal: não injeta HTML, links nem formatação no relatório. */
const esc = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/[\\`*_{}[\]<>|#]/g, "\\$&");
/** Plano de trabalho para um agente de código. Trechos do repositório ficam de fora: só caminho e linha, para o agente abrir o arquivo de verdade. */
export function plan(a: Assessment, m: Methodology, l: Lang, demo: boolean): string {
  const t = (pt: string, en: string) => (l === "en" ? en : pt), o: string[] = [`# ${t("Plano de melhoria", "Improvement plan")}: ${esc(a.repository)}`, ""];
  if (demo) o.push(`> ${t("Dados de demonstração. Não descreve um projeto real.", "Demonstration data. Does not describe a real project.")}`, "");
  o.push(t(`Feito pelo Skyforge no commit \`${a.commit.slice(0, 12)}\`, metodologia SAF ${a.methodology.version}.`, `Made by Skyforge at commit \`${a.commit.slice(0, 12)}\`, SAF methodology ${a.methodology.version}.`), "",
    `## ${t("Como usar", "How to use")}`, "", t("Salve este arquivo na raiz do projeto como `PLANO.md`, abra o projeto no Cursor e escreva:", "Save this file at the project root as `PLANO.md`, open the project in Cursor and write:"), "", `> ${t("Leia o PLANO.md. Faça só o primeiro item em aberto: abra os arquivos citados, confirme que o problema ainda existe, proponha a mudança e espere meu sim antes de editar. Depois rode os testes e marque o item.", "Read PLANO.md. Do only the first open item: open the cited files, confirm the problem still exists, propose the change and wait for my yes before editing. Then run the tests and tick the item.")}`, "", `## ${t("Itens, do mais importante para o menos", "Items, most important first")}`, "");
  a.recommendations.forEach((r, i) => {
    const c = m.criteria.find((x) => x.id === r.criterionId), got = a.criteria.find((x) => x.criterionId === r.criterionId), where = [...new Set((got?.evidence ?? []).filter((e) => e.path).map((e) => `\`${e.path!.replace(/[`\r\n]/g, "")}${e.startLine ? `:${e.startLine}` : ""}\``))].slice(0, 5), top = c?.rubric?.[l]?.at(-1);
    o.push(`- [ ] **${i + 1}. ${c?.name[l]}**`, `  - ${t("O que fazer", "What to do")}: ${r.text[l]}`, `  - ${t("Hoje", "Today")}: ${esc(got?.rationale[l] ?? "")}`, ...(where.length ? [`  - ${t("Onde olhar", "Where to look")}: ${where.join(", ")}`] : []), ...(top ? [`  - ${t("Pronto quando", "Done when")}: ${top}`] : []), "");
  });
  o.push(t("Quando terminar, refaça a análise no Skyforge para ver o que mudou.", "When you finish, run the analysis again on Skyforge to see what changed."), "");
  return o.join("\n");
}
function markdown(a: Assessment, m: Methodology, l: Lang, demo: boolean): string {
  const t = (pt: string, en: string) => (l === "en" ? en : pt);
  const o: string[] = [`# ${t("Relatório Skyforge", "Skyforge report")}: ${esc(a.repository)}`, ""];
  if (demo) o.push(`> ${t("Dados de demonstração. Não descreve um projeto real.", "Demonstration data. Does not describe a real project.")}`, "");
  o.push(`- Commit: \`${a.commit}\``, `- ${t("Metodologia", "Methodology")}: SAF ${a.methodology.version} (\`${a.methodology.hash.slice(0, 16)}\`)`, `- ${t("Tipo", "Kind")}: ${a.depth === "deep" ? t("análise completa", "full analysis") : t("raio-x", "X-ray")}`, `- ${t("Data", "Date")}: ${a.createdAt}`, "");
  o.push(a.aggregate.eligible ? `**${t("Índice geral", "Overall index")}: ${a.aggregate.score}** (${t("cobertura", "coverage")} ${Math.round(a.aggregate.coverage * 100)}%, ${t("faixa possível", "possible range")} ${a.aggregate.range!.low}–${a.aggregate.range!.high})` : `**${t("Sem índice geral", "No overall index")}.** ${a.aggregate.blockers.map((b) => b[l]).join(" ")}`, "");
  o.push(`| ${t("Dimensão", "Dimension")} | ${t("Nota", "Score")} | ${t("Cobertura", "Coverage")} |`, "|---|---:|---:|", ...a.dimensions.map((d) => `| ${m.dimensions.find((x) => x.id === d.dimension)!.name[l]} | ${d.score ?? "—"} | ${d.applicable ? `${Math.round(d.coverage * 100)}%` : "n/a"} |`), "");
  if (a.recommendations.length) o.push(`## ${t("O que melhorar primeiro", "What to improve first")}`, "", ...a.recommendations.slice(0, 10).map((r, i) => `${i + 1}. **${m.criteria.find((c) => c.id === r.criterionId)?.name[l]}** (+${r.gain}): ${r.text[l]}`), "");
  for (const d of m.dimensions) {
    o.push(`## ${d.name[l]}`, "");
    for (const c of a.criteria.filter((x) => x.dimension === d.id)) {
      o.push(`### ${m.criteria.find((x) => x.id === c.criterionId)?.name[l]}: ${c.status === "scored" ? `${c.score}/4` : c.status === "not_applicable" ? t("não se aplica", "not applicable") : t("evidência insuficiente", "insufficient evidence")}`, "", esc(c.rationale[l]), "");
      for (const e of c.evidence) o.push(`- ${e.path ? `${esc(e.path)}${e.startLine ? `:${e.startLine}` : ""}` : esc(e.url ?? t("repositório", "repository"))}${e.note ? ` ${esc(e.note[l])}` : ""}${e.excerpt ? `: ${esc(e.excerpt)}` : ""}`);
      if (c.evidence.length) o.push("");
    }
  }
  o.push(`## ${t("Limitações", "Limitations")}`, "", ...a.limitations.map((x) => `- ${x[l]}`), "", t("Este relatório avalia um projeto, não pessoas, e não deve decidir contratações.", "This report assesses a project, not people, and must not decide hiring."), "");
  return o.join("\n");
}
