import type { Assessment, Evidence, Text } from "./types.ts";

/**
 * O que dois portfólios somam. Não há placar: a pergunta é o que uma pessoa já demonstrou e pode levar
 * à outra, o que as duas dominam e o que ainda falta às duas. Tudo vem de critérios com evidência.
 */
export interface Side { projects: { name: string; role: string; assessment: Assessment }[]; competences: { id: string; score: number }[] }
export type Holder = 0 | 1 | "both" | null;
export interface Offer { criterionId: string; from: 0 | 1; source: { project: string; evidence: Evidence | null }; need: { project: string; text: Text } }
export interface Together {
  sky: { id: string; scores: [number | null, number | null]; holder: Holder }[];
  offers: [Offer[], Offer[]];
  shared: string[];
  open: { criterionId: string; text: Text }[];
  languages: { shared: string[]; only: [string[], string[]] };
}
/** Diferença menor que isso é tratada como igual: a leitura não é tão fina. */
export const NEAR = 8;
const STRONG = 3;

export function together(a: Side, b: Side, competenceIds: string[]): Together {
  const own = [a, b].map((s) => s.projects.filter((p) => p.role === "author" || p.role === "maintainer"));
  // Melhor demonstração de cada critério, com o projeto de origem.
  const best = own.map((ps) => {
    const m = new Map<string, { score: number; project: string; evidence: Evidence | null }>();
    for (const p of ps) for (const c of p.assessment.criteria) if (c.status === "scored" && c.score! > (m.get(c.criterionId)?.score ?? -1)) m.set(c.criterionId, { score: c.score!, project: p.name, evidence: c.evidence.find((e) => e.url && e.path) ?? c.evidence.find((e) => e.url) ?? null });
    return m;
  }) as [Map<string, { score: number; project: string; evidence: Evidence | null }>, Map<string, { score: number; project: string; evidence: Evidence | null }>];
  const needs = own.map((ps) => {
    const m = new Map<string, { project: string; text: Text; priority: number }>();
    for (const p of ps) for (const r of p.assessment.recommendations) /* 1 é o mais urgente */ if (r.priority < (m.get(r.criterionId)?.priority ?? Infinity)) m.set(r.criterionId, { project: p.name, text: r.text, priority: r.priority });
    return m;
  });
  // Só é oferta quando quem recebe ainda não demonstrou aquilo em nenhum projeto próprio.
  const offers = ([0, 1] as const).map((from) => {
    const to = from ? 0 : 1;
    return [...needs[to]!].filter(([id]) => (best[from].get(id)?.score ?? 0) >= STRONG && (best[to].get(id)?.score ?? 0) < STRONG)
      .sort((x, y) => x[1].priority - y[1].priority)
      .map(([criterionId, n]): Offer => ({ criterionId, from, source: { project: best[from].get(criterionId)!.project, evidence: best[from].get(criterionId)!.evidence }, need: { project: n.project, text: n.text } }));
  }) as [Offer[], Offer[]];
  const ids = [...best[0].keys()].filter((id) => best[1].has(id));
  const open = ids.filter((id) => best[0].get(id)!.score < STRONG && best[1].get(id)!.score < STRONG).flatMap((criterionId) => { const x = needs[0]!.get(criterionId), y = needs[1]!.get(criterionId), n = x ?? y; return n ? [{ criterionId, text: n.text, priority: Math.min(x?.priority ?? Infinity, y?.priority ?? Infinity) }] : []; }).sort((x, y) => x.priority - y.priority);
  const langs = own.map((ps) => { const all = new Map<string, number>(); for (const p of ps) for (const l of p.assessment.classification.languages) all.set(l.name, (all.get(l.name) ?? 0) + l.bytes); const sum = [...all.values()].reduce((s, n) => s + n, 0); return [...all].filter(([, n]) => n / sum >= 0.05).sort((x, y) => y[1] - x[1]).map(([n]) => n); }) as [string[], string[]];
  return {
    sky: competenceIds.map((id) => { const x = a.competences.find((c) => c.id === id)?.score ?? null, y = b.competences.find((c) => c.id === id)?.score ?? null; return { id, scores: [x, y], holder: x == null && y == null ? null : y == null ? 0 : x == null ? 1 : Math.abs(x - y) < NEAR ? "both" : x > y ? 0 : 1 }; }),
    offers, shared: ids.filter((id) => best[0].get(id)!.score >= STRONG && best[1].get(id)!.score >= STRONG), open: open.map(({ criterionId, text }) => ({ criterionId, text })),
    languages: { shared: langs[0].filter((l) => langs[1].includes(l)), only: [langs[0].filter((l) => !langs[1].includes(l)), langs[1].filter((l) => !langs[0].includes(l))] },
  };
}
/** Critérios cujo nome descreve o risco: como ponto forte, a frase precisa dizer o contrário. */
export const AS_STRENGTH: Record<string, Text> = { C4: { pt: "Código sem riscos evidentes", en: "Code without evident risks" }, F2: { pt: "Independência de fornecedores", en: "Vendor independence" } };
