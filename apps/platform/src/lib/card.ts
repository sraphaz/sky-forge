import { COMPETENCES, type Lang } from "@sky-forge/engine";
import type { CardData, TierId } from "../../../../packages/ui/src/card.ts";
import type { Ctx } from "../server/context.ts";
import type { profile } from "../server/portfolio.ts";
const SHORT: Record<string, [string, string]> = { engineering: ["Engenharia", "Engineering"], architecture: ["Arquitetura", "Architecture"], security: ["Segurança", "Security"], communication: ["Documentação", "Docs"], specification: ["Concepção", "Conception"], autonomy: ["Autonomia", "Autonomy"], efficiency: ["Eficiência", "Efficiency"] };
/** Só perfis reivindicados têm trajetória e, portanto, carta. */
export function cardOf(d: ReturnType<typeof profile>, ctx: Ctx, lang: Lang, image = true): CardData | null {
  if (!d.progress || !d.competences.length) return null;
  const read = d.owned.filter((o) => o.report);
  return { login: d.p.login, name: d.p.name ?? d.p.login, avatar: image ? d.p.avatar_url : null, tier: { id: d.progress.tier.id as TierId, name: d.progress.tier.name[lang] }, level: d.progress.level, preview: false, projects: read.length, demo: /^demo-/.test(d.p.login),
    evidence: read.reduce((s, o) => s + o.report!.criteria.reduce((n, c) => n + (c.status === "scored" ? c.evidence.length : 0), 0), 0), method: `SAF ${ctx.methodology.version}`,
    stars: COMPETENCES.map((c) => { const x = d.competences.find((k) => k.id === c.id); return { id: c.id, label: SHORT[c.id]![lang === "en" ? 1 : 0], score: x?.score ?? null, projects: x?.projects ?? 0 }; }) };
}
