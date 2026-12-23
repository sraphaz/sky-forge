import { AS_STRENGTH } from "../together.ts";
import { attributable, COMPETENCES } from "../recognition.ts";
import type { Lang, Methodology } from "../types.ts";
import type { Portfolio } from "./portfolio.ts";
/** As três competências mais fortes, cada uma com até dois critérios bem demonstrados e o arquivo que prova. */
export function strongest(p: Portfolio, names: (id: string) => string, lang: Lang) {
  const own = p.projects.filter((x) => attributable(x.role));
  return [...p.totals.competences].sort((a, b) => b.score - a.score).flatMap((c) => {
    const items = COMPETENCES.find((x) => x.id === c.id)!.criteria.flatMap((id) => own.flatMap((x) => x.assessment.criteria.filter((r) => r.criterionId === id && r.status === "scored" && r.score! >= 3).map((r) => ({ r, x, url: r.evidence.find((e) => e.url && e.path)?.url }))).filter((i) => i.url).sort((a, b) => b.r.score! - a.r.score!).slice(0, 1)).sort((a, b) => b.r.score! - a.r.score!).slice(0, 2);
    return items.length ? [{ id: c.id, score: c.score, items: items.map((i) => ({ name: AS_STRENGTH[i.r.criterionId]?.[lang] ?? names(i.r.criterionId), project: i.x.name, url: i.url! })) }] : [];
  }).slice(0, 3);
}
export const criterionNames = (m: Methodology, lang: Lang) => (id: string) => m.criteria.find((c) => c.id === id)!.name[lang];
