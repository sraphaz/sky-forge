import type { Classification, CriterionResult, ImpactClaim, Methodology, Recommendation } from "./types.ts";

/** Regras cruzadas: um critério não pode afirmar o que outro, mais direto, já desmentiu. */
export function reconcile(results: CriterionResult[]): CriterionResult[] {
  const by = new Map(results.map((r) => [r.criterionId, r]));
  const cap = (id: string, max: number, pt: string, en: string) => {
    const r = by.get(id);
    if (r?.status === "scored" && r.score! > max) by.set(id, { ...r, score: max, confidence: "low", rationale: { pt: `${r.rationale.pt} Limitado a ${max}: ${pt}`, en: `${r.rationale.en} Capped at ${max}: ${en}` } });
  };
  const s = (id: string) => (by.get(id)?.status === "scored" ? by.get(id)!.score! : null);
  if (s("E3") != null && s("E3")! <= 1) {
    cap("E1", 2, "o propósito descrito não corresponde ao que está implementado.", "the described purpose does not match what is implemented.");
    cap("E2", 2, "o benefício descrito depende de algo ainda não implementado.", "the described benefit depends on something not yet implemented.");
    for (const id of ["H1", "H2"]) cap(id, 1, "impacto alegado sem implementação correspondente.", "claimed impact without a matching implementation.");
  }
  if (s("C1") === 0) cap("C6", 1, "há credencial exposta no código.", "a credential is exposed in the code.");
  // Toda nota precisa de evidência. Se escapou alguma sem, ela deixa de ser nota.
  return [...by.values()].map((r) => r.status === "scored" && r.evidence.length === 0
    ? { ...r, status: "insufficient_evidence", score: null, confidence: null, rationale: { pt: "Resultado descartado: sem evidência associada.", en: "Result discarded: no associated evidence." } } : r);
}

export function recommend(m: Methodology, results: CriterionResult[]): Recommendation[] {
  const W = new Map(m.dimensions.map((d) => [d.id, d.weight]));
  const sum = new Map<string, number>();
  for (const r of results) if (r.status !== "not_applicable") sum.set(r.dimension, (sum.get(r.dimension) ?? 0) + r.weight);
  const cost = { S: 1, M: 1.6, L: 2.6 };
  return results.filter((r) => r.recommendation && (r.status === "insufficient_evidence" ? r.origin === "hybrid" : r.status === "scored" && r.score! < 3)).map((r) => {
    const c = m.criteria.find((x) => x.id === r.criterionId)!;
    // Ganho máximo no índice se o critério chegasse a 4, em pontos.
    const gain = (W.get(r.dimension)! * r.weight * (4 - (r.score ?? 2))) / (4 * sum.get(r.dimension)!);
    const urgent = r.criterionId === "C1" && r.score! <= 1 ? 100 : 0;
    return { criterionId: r.criterionId, gain: Math.round(gain * 10) / 10, effort: c.effort, text: c.recommendation, evidence: r.evidence, priority: urgent + gain / cost[c.effort] };
  }).sort((a, b) => b.priority - a.priority || (a.criterionId < b.criterionId ? -1 : 1)).map((r, i) => ({ ...r, priority: i + 1 }));
}

/** Mantém separados o que o projeto diz querer, o que poderia causar e o que mostrou ter causado. */
export function impactClaims(results: CriterionResult[], cls: Classification): ImpactClaim[] {
  const by = new Map(results.map((r) => [r.criterionId, r]));
  const out: ImpactClaim[] = [];
  const e1 = by.get("E1"), e2 = by.get("E2"), e3 = by.get("E3");
  if (e1?.status === "scored" && e1.score! > 0) out.push({ stage: "declared", statement: e1.evidence.find((e) => e.excerpt)?.excerpt ?? null, note: { pt: "O que o projeto diz que pretende. Não comprova efeito.", en: "What the project says it intends. Does not prove effect." }, evidence: e1.evidence });
  if (e2?.status === "scored" && e3?.status === "scored" && e3.score! >= 2 && cls.sourceFiles > 0) out.push({ stage: "potential", statement: null, note: { pt: "Há público ou problema declarado e implementação correspondente: o efeito é possível, ainda não observado.", en: "There is a declared audience or problem and a matching implementation: effect is possible, not yet observed." }, evidence: [...e2.evidence, ...e3.evidence].slice(0, 5) });
  // Participação externa (H3) indica uso, mas não prova efeito; por isso não vira "demonstrado".
  for (const id of ["H1", "H2"]) {
    const h = by.get(id);
    if (h?.status === "scored" && h.score! >= 2) out.push({ stage: "demonstrated", statement: h.evidence.find((e) => e.excerpt)?.excerpt ?? null, note: h.rationale, evidence: h.evidence });
  }
  return out;
}
