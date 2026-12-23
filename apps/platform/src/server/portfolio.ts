import { attribute, attributable, competences, level, rank, themeScore, xpEvents, type Assessment, type Role as WorkRole } from "@sky-forge/engine";
import { sha256 } from "./crypto.ts";
import { audit, json, type Ctx, type Viewer } from "./context.ts";
import { now, type Row } from "./db.ts";
import { AppError, notFound } from "./errors.ts";
import type { GhRepo } from "./github.ts";
import { enqueue, latestReport } from "./runs.ts";

const AUTO_REPOS = 6, HOUR = 3_600_000;

export function upsertRepo(ctx: Ctx, r: GhRepo): number {
  // Renomeado no GitHub: o id manda; o nome antigo é liberado.
  ctx.db.run("UPDATE repositories SET full_name = full_name || '~' || id WHERE full_name = ? AND github_id != ?", r.fullName, r.id);
  ctx.db.run(`INSERT INTO repositories (github_id, full_name, owner, description, url, is_private, is_fork, archived, language, stars, license, topics, homepage, default_branch, pushed_at, created_at, synced_at, is_demo)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(github_id) DO UPDATE SET full_name=excluded.full_name, owner=excluded.owner, description=excluded.description, url=excluded.url, is_private=excluded.is_private,
    is_fork=excluded.is_fork, archived=excluded.archived, language=excluded.language, stars=excluded.stars, license=excluded.license, topics=excluded.topics, homepage=excluded.homepage, default_branch=excluded.default_branch, pushed_at=excluded.pushed_at, synced_at=excluded.synced_at`,
    r.id, r.fullName, r.owner, r.description, r.url, +r.isPrivate, +r.isFork, +r.archived, r.language, r.stars, r.licenseSpdx, JSON.stringify(r.topics), r.homepage, r.defaultBranch, r.pushedAt, r.createdAt, now(), +(ctx.cfg.mode === "demo"));
  const id = ctx.db.get("SELECT id FROM repositories WHERE github_id = ?", r.id)!.id as number;
  // Ficou privado: tudo o que era público sobre ele sai do ar.
  if (r.isPrivate) { ctx.db.run("DELETE FROM ranking_entries WHERE repository_id = ?", id); ctx.db.run("DELETE FROM assessments WHERE repository_id = ? AND account_id IS NULL", id); ctx.db.run("UPDATE assessment_runs SET published = 0 WHERE published = 1 AND assessment_id IN (SELECT id FROM assessments WHERE repository_id = ?)", id); }
  return id;
}
export const isSuppressed = (ctx: Ctx, login: string) => !!ctx.db.get("SELECT 1 FROM suppressed_logins WHERE login_hash = ?", sha256(login.toLowerCase()));

/** Descobre o portfólio e enfileira a análise inicial dos projetos mais recentes. */
export async function indexProfile(ctx: Ctx, login: string, v: Viewer | null): Promise<string> {
  if (isSuppressed(ctx, login)) throw new AppError(410, "opted_out", "Esta pessoa pediu para não aparecer no Skyforge.", "This person asked not to appear on Skyforge.");
  const cur = ctx.db.get("SELECT * FROM portfolios WHERE login = ?", login);
  const mine = !!v && cur?.user_id === v.userId;
  const failed = !!ctx.db.get("SELECT 1 FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id JOIN repositories r ON r.id = a.repository_id WHERE r.owner = ? COLLATE NOCASE AND a.account_id IS NULL AND u.depth = 'index' AND u.state = 'failed' AND u.rowid = (SELECT u2.rowid FROM assessment_runs u2 WHERE u2.assessment_id = u.assessment_id AND u2.depth = 'index' ORDER BY u2.created_at DESC, u2.rowid DESC LIMIT 1) LIMIT 1", login);
  if (cur && Date.now() - Date.parse(cur.synced_at) < (mine ? HOUR / 6 : 6 * HOUR) && !failed) return cur.login;
  const u = await ctx.gh.user(login);
  const [repos, external] = await Promise.all([ctx.gh.repos(u.login), ctx.gh.external(u.login).catch(() => [])]);
  const own = repos.filter((r) => !r.isFork);
  const chosen = own.filter((r) => r.sizeKb > 0).slice(0, AUTO_REPOS);
  const details = await Promise.all(chosen.map(async (r) => ({ r, h: await ctx.gh.history(r.fullName, false), sha: await ctx.gh.head(r.fullName, r.defaultBranch) })));
  const contributors = new Map(details.map((d) => [d.r.fullName, d.h.contributors]));
  ctx.db.tx(() => {
    ctx.db.run(`INSERT INTO portfolios (login, name, avatar_url, bio, synced_at, is_demo) VALUES (?,?,?,?,?,?) ON CONFLICT(login) DO UPDATE SET login=excluded.login, name=excluded.name, avatar_url=excluded.avatar_url, bio=excluded.bio, synced_at=excluded.synced_at`, u.login, u.name, u.avatarUrl, u.bio, now(), +(ctx.cfg.mode === "demo"));
    ctx.db.run("DELETE FROM contributions WHERE login = ?", u.login);
    for (const r of repos) {
      upsertRepo(ctx, r);
      const a = attribute(u.login, { owner: r.owner, isFork: r.isFork, ...(contributors.get(r.fullName) ? { contributors: contributors.get(r.fullName)! } : {}) });
      ctx.db.run("INSERT INTO contributions VALUES (?,?,'owned',?,?,NULL,?)", u.login, r.fullName, a.role, a.share, r.url);
    }
    for (const e of external.slice(0, 30)) ctx.db.run("INSERT INTO contributions VALUES (?,?,'external','contributor',NULL,?,?) ON CONFLICT DO NOTHING", u.login, e.repository, e.mergedPulls, e.url);
    for (const d of details) enqueue(ctx, { repositoryId: ctx.db.get("SELECT id FROM repositories WHERE full_name = ?", d.r.fullName)!.id, accountId: null, depth: "index", sha: d.sha });
    audit(ctx.db, v ? `user:${v.userId}` : "anon", "profile.indexed", `portfolio:${sha256(u.login.toLowerCase()).slice(0, 12)}`, "ok", `${repos.length} repos`);
  });
  refreshRecognition(ctx, u.login);
  return u.login;
}

export function profile(ctx: Ctx, login: string, v: Viewer | null) {
  const p = ctx.db.get("SELECT * FROM portfolios WHERE login = ?", login);
  if (!p) throw notFound();
  const mine = !!v && p.user_id === v.userId;
  if (p.visibility === "private" && !mine) throw notFound();
  const work = ctx.db.all("SELECT c.*, r.id AS repo_id, r.description, r.language, r.stars, r.is_fork, r.pushed_at, r.is_private FROM contributions c LEFT JOIN repositories r ON r.full_name = c.repository WHERE c.login = ? ORDER BY r.pushed_at DESC", p.login).filter((w) => !w.is_private);
  const owned = work.filter((w) => w.kind === "owned").map((w) => {
    const report = w.repo_id ? latestReport(ctx, w.repo_id, null, "index") : null;
    const run = w.repo_id ? ctx.db.get("SELECT u.id, u.state, u.stage FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE a.repository_id = ? AND a.account_id IS NULL AND u.depth = 'index' ORDER BY u.created_at DESC, u.rowid DESC LIMIT 1", w.repo_id) : null;
    return { ...w, role: w.role as WorkRole, repository: w.repository as string, share: w.share as number | null, description: w.description as string | null, pushed_at: w.pushed_at as string | null, report, run };
  });
  const analyzed = owned.filter((o) => o.report);
  const xp = ctx.db.get<{ n: number }>("SELECT COALESCE(SUM(xp), 0) AS n FROM experience_events WHERE login = ?", p.login)!.n;
  return { p, mine, claimed: !!p.user_id, owned, external: work.filter((w) => w.kind === "external"), pending: owned.filter((o) => o.run && ["queued", "running"].includes(o.run.state)).length,
    competences: competences(analyzed.map((o) => ({ role: o.role, assessment: o.report! }))), progress: p.user_id ? level(ctx.progression, xp) : null,
    achievements: ctx.db.all("SELECT * FROM achievements WHERE login = ? ORDER BY earned_at", p.login), events: ctx.db.all("SELECT * FROM experience_events WHERE login = ? ORDER BY created_at DESC, event_key LIMIT 200", p.login),
    rankings: ctx.db.all("SELECT theme, repository_id, score, cohort FROM ranking_entries WHERE login = ? AND methodology_version = ?", p.login, ctx.methodology.version) };
}

/** Cópia idêntica de um projeto mais antigo não gera XP nem posição. */
const isCopy = (ctx: Ctx, repoId: number, fingerprint: string) => !!ctx.db.get("SELECT 1 FROM repository_snapshots s JOIN repositories r ON r.id = s.repository_id JOIN repositories me ON me.id = ? WHERE s.fingerprint = ? AND r.id != me.id AND r.is_private = 0 AND (COALESCE(r.created_at, '') < COALESCE(me.created_at, '') OR (COALESCE(r.created_at,'') = COALESCE(me.created_at,'') AND r.id < me.id))", repoId, fingerprint);

/** Recalcula ranking e concede XP a partir da análise inicial vigente. Idempotente. */
export function refreshRecognition(ctx: Ctx, login: string) {
  const { db, methodology: m, progression: g } = ctx;
  const p = db.get("SELECT * FROM portfolios WHERE login = ?", login);
  if (!p) return;
  db.tx(() => {
    db.run("DELETE FROM ranking_entries WHERE login = ?", p.login);
    if (!p.user_id) return;
    for (const w of db.all("SELECT c.role, r.id FROM contributions c JOIN repositories r ON r.full_name = c.repository WHERE c.login = ? AND c.kind = 'owned' AND r.is_private = 0 AND r.is_fork = 0", p.login)) {
      const row = db.get("SELECT u.id, u.report FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE a.repository_id = ? AND a.account_id IS NULL AND u.depth = 'index' AND u.state = 'succeeded' AND u.methodology_version = ? ORDER BY u.finished_at DESC, u.rowid DESC LIMIT 1", w.id, m.version);
      if (!row) continue;
      const a = json<Assessment | null>(row.report, null);
      if (!a || isCopy(ctx, w.id, a.treeFingerprint)) continue;
      const disputed = db.get("SELECT 1 FROM disputes WHERE run_id = ? AND state = 'accepted'", row.id);
      if (disputed) continue;
      for (const e of xpEvents(g, a, w.role as WorkRole)) {
        if (e.kind === "milestone" && !db.get("SELECT 1 FROM experience_events WHERE login = ? AND repository = ?", p.login, e.repository) && db.get<{ n: number }>("SELECT COUNT(DISTINCT repository) AS n FROM experience_events WHERE login = ? AND kind = 'milestone'", p.login)!.n >= g.xp.max_repositories_counted) continue;
        if (db.get("SELECT 1 FROM experience_events WHERE login = ? AND ref = ? AND fingerprint = ? AND repository != ?", p.login, e.ref, e.fingerprint, e.repository)) continue;
        const added = db.run("INSERT INTO experience_events VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING", p.login, e.key, e.kind, e.ref, e.repository, e.fingerprint, e.xp, row.id, now()).changes;
        if (added && e.kind === "achievement") db.run("INSERT INTO achievements VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING", p.login, e.ref, e.repository, row.id, now());
      }
      if (p.ranking_opt_in && p.visibility === "public" && (attributable(w.role) || w.role === "collaborator")) for (const t of m.rankings.themes) {
        const s = themeScore(m, t, a);
        if (s.eligible) db.run("INSERT INTO ranking_entries VALUES (?,?,?,?,?,?,?,?,?)", t.id, w.id, p.login, row.id, m.version, s.cohort, s.score, s.coverage, now());
      }
    }
  });
}
export function ranking(ctx: Ctx, theme: string) {
  const t = ctx.methodology.rankings.themes.find((x) => x.id === theme);
  if (!t) throw notFound();
  const rows = ctx.db.all<Row & { score: number; cohort: string }>("SELECT e.*, r.full_name, r.description, r.id AS repo_id FROM ranking_entries e JOIN repositories r ON r.id = e.repository_id WHERE e.theme = ? AND e.methodology_version = ? ORDER BY e.score DESC, r.full_name", theme, ctx.methodology.version);
  const cohorts = [...Map.groupBy(rows, (r) => r.cohort)].map(([id, list]) => ({ id, open: list.length >= ctx.methodology.rankings.min_cohort, entries: rank(list) }));
  return { theme: t, cohorts: cohorts.sort((a, b) => b.entries.length - a.entries.length) };
}
/** Projetos com público ou comunidade declarados, sem ordenar por popularidade. */
export function discover(ctx: Ctx, q: { kind?: string; term?: string; purpose?: boolean }) {
  const rows = ctx.db.all("SELECT r.*, s.kind, s.stage, p.login FROM repositories r JOIN portfolios p ON p.login = r.owner JOIN repository_snapshots s ON s.repository_id = r.id WHERE r.is_private = 0 AND r.is_fork = 0 AND p.visibility = 'public' AND p.user_id IS NOT NULL AND s.collected_at = (SELECT MAX(collected_at) FROM repository_snapshots WHERE repository_id = r.id) ORDER BY r.pushed_at DESC LIMIT 300");
  const term = q.term?.trim().toLowerCase().slice(0, 80);
  return rows.filter((r) => (!q.kind || r.kind === q.kind) && (!term || `${r.full_name} ${r.description ?? ""} ${r.topics}`.toLowerCase().includes(term)))
    .map((r) => ({ ...r, full_name: r.full_name as string, owner: r.owner as string, description: r.description as string | null, pushed_at: r.pushed_at as string | null, report: latestReport(ctx, r.id, null, "index") })).filter((r) => r.report && (!q.purpose || r.report.impact.some((i) => i.stage === "potential")));
}

export function forgetProfile(ctx: Ctx, login: string) {
  ctx.db.tx(() => {
    ctx.db.run("DELETE FROM assessments WHERE account_id IS NULL AND repository_id IN (SELECT id FROM repositories WHERE owner = ?)", login);
    ctx.db.run("DELETE FROM portfolios WHERE login = ?", login);
    ctx.db.run("DELETE FROM repositories WHERE owner = ? AND id NOT IN (SELECT repository_id FROM assessments) AND id NOT IN (SELECT repository_id FROM repository_grants)", login);
    ctx.db.run("DELETE FROM http_cache WHERE url LIKE ? OR url LIKE ?", `/users/${login}%`, `/repos/${login}/%`);
    ctx.db.run("INSERT INTO suppressed_logins VALUES (?,?) ON CONFLICT DO NOTHING", sha256(login.toLowerCase()), now());
  });
}
