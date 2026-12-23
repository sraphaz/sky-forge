import type { Assessment, Methodology } from "./types.ts";

export interface Run { project: string; usd: number; seconds: number; assessment: Assessment }
/** Metas para poder cobrar. Mudar exige registrar o motivo em docs/platform/TESTES.md. */
export const GOALS = { stable: 0.9, scored: 0.8 };
const pct = (n: number) => `${Math.round(n * 100)}%`, br = (n: number, d = 2) => n.toFixed(d).replace(".", ",");

/** Compara leituras repetidas do mesmo commit. Só olha critérios em que a IA participa. */
export function summarize(runs: Run[], m: Methodology, usdBrl: number, model: string): { ok: boolean; stable: number; scored: number; markdown: string } {
  const ai = new Set(m.criteria.filter((c) => c.method !== "deterministic").map((c) => c.id)), projects = [...new Set(runs.map((r) => r.project))];
  let same = 0, pairs = 0, scored = 0, total = 0;
  const shaky: string[] = [], rows: string[] = [];
  for (const p of projects) {
    const rs = runs.filter((r) => r.project === p), spent = rs.map((r) => r.usd);
    for (const id of ai) {
      const got = rs.map((r) => r.assessment.criteria.find((c) => c.criterionId === id)).filter((c) => c && c.status !== "not_applicable").map((c) => c!);
      if (!got.length) continue;
      total += got.length; scored += got.filter((c) => c.status === "scored").length;
      const scores = got.map((c) => c.score);
      // Estável: nenhuma leitura se afasta mais de um ponto das outras, e nenhuma fica sem nota sozinha.
      const nums = scores.filter((s): s is number => s !== null), spread = nums.length ? Math.max(...nums) - Math.min(...nums) : 0, mixed = nums.length > 0 && nums.length < scores.length;
      if (rs.length > 1) { pairs++; if (spread <= 1 && !mixed) same++; else shaky.push(`- ${p}, ${m.criteria.find((c) => c.id === id)!.name.pt}: ${scores.map((s) => s ?? "sem nota").join(", ")}`); }
    }
    const avg = spent.reduce((a, b) => a + b, 0) / spent.length;
    rows.push(`| ${p} | ${rs.length} | US$ ${br(avg, 3)} (R$ ${br(avg * usdBrl)}) | US$ ${br(Math.max(...spent), 3)} | ${Math.round(rs.reduce((a, r) => a + r.seconds, 0) / rs.length)} s |`);
  }
  const stable = pairs ? same / pairs : 0, share = total ? scored / total : 0, ok = pairs > 0 && stable >= GOALS.stable && share >= GOALS.scored;
  const markdown = [`# Prova da leitura por IA`, "", `Modelo ${model}, metodologia SAF ${m.version}, ${runs.length} leituras.`, "", `**${ok ? "Dentro das metas." : "Ainda fora das metas: não abra a venda."}**`, "",
    `- Notas estáveis entre leituras: ${pairs ? pct(stable) : "não medido, use --runs 2 ou mais"} (meta: ${pct(GOALS.stable)})`, `- Critérios com nota e citação conferida: ${pct(share)} (meta: ${pct(GOALS.scored)})`, `- Gasto total: US$ ${br(runs.reduce((a, r) => a + r.usd, 0))}`, "",
    "| Projeto | Leituras | Custo médio | Maior custo | Tempo |", "|---|---:|---:|---:|---:|", ...rows, "", ...(shaky.length ? ["## Notas que variaram", "", ...shaky, ""] : []),
    "## O que a conta não mede", "", "Se o plano é útil. Mostre o relatório a quem conhece o projeto e anote, para cada item: está certo? você faria? pagaria R$ 20 por isto?", ""].join("\n");
  return { ok, stable, scored: share, markdown };
}
