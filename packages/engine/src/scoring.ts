import type { Aggregate, Confidence, CriterionResult, Depth, DimensionScore, Methodology, Text } from "./types.ts";

const round = (n: number, d = 1) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

/** Menor nível que cobre ao menos metade do peso avaliado. Ordinal, nunca uma probabilidade. */
export function combineConfidence(items: { confidence: Confidence | null; weight: number }[]): Confidence | null {
  const w: Record<Confidence, number> = { high: 0, medium: 0, low: 0 };
  let total = 0;
  for (const i of items) if (i.confidence) { w[i.confidence] += i.weight; total += i.weight; }
  if (!total) return null;
  return w.low / total > 0.33 ? "low" : w.high / total >= 0.67 ? "high" : "medium";
}

/**
 * nota(d)      = 100 × Σ peso·(nota/4) / Σ peso            sobre critérios pontuados
 * cobertura(d) = Σ peso pontuado / Σ peso aplicável        "não aplicável" sai dos dois lados
 */
export function scoreDimensions(m: Methodology, results: CriterionResult[]): DimensionScore[] {
  return m.dimensions.map((d) => {
    const mine = results.filter((r) => r.dimension === d.id);
    const applicable = mine.filter((r) => r.status !== "not_applicable");
    const scored = mine.filter((r) => r.status === "scored");
    const wa = applicable.reduce((s, r) => s + r.weight, 0), ws = scored.reduce((s, r) => s + r.weight, 0);
    return {
      dimension: d.id, applicable: applicable.length > 0,
      score: ws ? round((100 * scored.reduce((s, r) => s + r.weight * (r.score! / 4), 0)) / ws) : null,
      coverage: wa ? round(ws / wa, 4) : 0, confidence: combineConfidence(scored),
      scored: scored.length, applicableCount: applicable.length,
    };
  });
}

export function aggregate(m: Methodology, dims: DimensionScore[], depth: Depth): Aggregate {
  const weight = new Map(m.dimensions.map((d) => [d.id, d.weight]));
  const name = new Map(m.dimensions.map((d) => [d.id, d.name]));
  const applicable = dims.filter((d) => d.applicable);
  const W = applicable.reduce((s, d) => s + weight.get(d.dimension)!, 0);
  const coverage = W ? round(applicable.reduce((s, d) => s + weight.get(d.dimension)! * d.coverage, 0) / W, 4) : 0;
  const blockers: Text[] = [];
  if (!m.aggregate.depths.includes(depth)) blockers.push({ pt: "A análise inicial não calcula índice geral.", en: "The initial analysis does not compute an overall index." });
  if (coverage < m.aggregate.min_coverage) blockers.push({ pt: `Cobertura de ${pct(coverage)}, abaixo do mínimo de ${pct(m.aggregate.min_coverage)}.`, en: `Coverage of ${pct(coverage)}, below the ${pct(m.aggregate.min_coverage)} minimum.` });
  for (const id of m.aggregate.essential_dimensions) {
    const d = dims.find((x) => x.dimension === id)!;
    const n = name.get(id)!;
    if (!d.applicable) blockers.push({ pt: `${n.pt}: dimensão essencial sem critérios aplicáveis.`, en: `${n.en}: essential dimension with no applicable criteria.` });
    else if (d.coverage < m.aggregate.min_dimension_coverage) blockers.push({ pt: `${n.pt}: evidência insuficiente em dimensão essencial.`, en: `${n.en}: insufficient evidence in an essential dimension.` });
  }
  const scored = applicable.filter((d) => d.score != null);
  // Cada dimensão pesa na proporção do que foi de fato avaliado nela.
  const eff = (d: DimensionScore) => weight.get(d.dimension)! * d.coverage;
  const we = scored.reduce((s, d) => s + eff(d), 0);
  const mean = we ? scored.reduce((s, d) => s + eff(d) * d.score!, 0) / we : null;
  const eligible = blockers.length === 0 && mean != null;
  return {
    eligible, score: eligible ? round(mean) : null, coverage,
    confidence: combineConfidence(scored.map((d) => ({ confidence: d.confidence, weight: eff(d) }))),
    // Onde o índice poderia chegar se tudo o que falta fosse 0 ou 4.
    range: eligible ? { low: round(mean * coverage), high: round(mean * coverage + 100 * (1 - coverage)) } : null,
    blockers,
  };
}
const pct = (n: number) => `${Math.round(n * 100)}%`;
