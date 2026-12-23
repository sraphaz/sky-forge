import { COMPETENCES, type Lang } from "@sky-forge/engine";
import type { CardData, TierId } from "../../../../packages/ui/src/card.ts";
import { SKILLS } from "../../../../packages/ui/src/labels.ts";
import type { Ctx } from "../server/context.ts";
import type { profile } from "../server/portfolio.ts";
/** Só perfis reivindicados têm trajetória e, portanto, carta. */
export function cardOf(d: ReturnType<typeof profile>, ctx: Ctx, lang: Lang, image = true): CardData | null {
  if (!d.progress || !d.competences.length) return null;
  const read = d.owned.filter((o) => o.report);
  return { login: d.p.login, name: d.p.name ?? d.p.login, avatar: image ? d.p.avatar_url : null, tier: { id: d.progress.tier.id as TierId, name: d.progress.tier.name[lang] }, level: d.progress.level, preview: false, projects: read.length, demo: /^demo-/.test(d.p.login),
    evidence: read.reduce((s, o) => s + o.report!.criteria.reduce((n, c) => n + (c.status === "scored" ? c.evidence.length : 0), 0), 0), method: `SAF ${ctx.methodology.version}`,
    stars: COMPETENCES.map((c) => { const x = d.competences.find((k) => k.id === c.id); return { id: c.id, label: SKILLS[c.id]![lang][0], score: x?.score ?? null, projects: x?.projects ?? 0 }; }) };
}
