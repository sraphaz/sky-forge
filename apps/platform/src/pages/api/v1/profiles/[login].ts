import type { APIRoute } from "astro";
import { profile } from "../../../../server/portfolio.ts";
export const GET: APIRoute = ({ params, locals: { ctx, viewer } }) => {
  const d = profile(ctx, params.login!, viewer);
  return Response.json({ demonstration: ctx.cfg.mode === "demo", login: d.p.login, name: d.p.name, claimed: d.claimed, trajectory: d.progress && { level: d.progress.level, tier: d.progress.tier.id, xp: d.progress.xp }, competences: d.competences, achievements: d.achievements.map((a) => ({ id: a.achievement, repository: a.repository, run: a.run_id, earned_at: a.earned_at })),
    projects: d.owned.map((o) => ({ repository: o.repository, role: o.role, commit_share: o.share, run: o.report?.runId ?? null, dimensions: o.report?.dimensions ?? null })), external: d.external.map((e) => ({ repository: e.repository, merged_pulls: e.merged_pulls })), pending: d.pending });
};
