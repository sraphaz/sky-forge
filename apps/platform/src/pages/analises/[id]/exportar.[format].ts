import type { APIRoute } from "astro";
import { plan, type Assessment, type Lang, type Methodology } from "@sky-forge/engine";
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
