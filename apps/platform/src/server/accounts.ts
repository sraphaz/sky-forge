import { open, seal, sha256, token } from "./crypto.ts";
import { audit, json, type Account, type Ctx, type Role, type Viewer } from "./context.ts";
import { DAY, later, now } from "./db.ts";
import { forbidden, invalid, notFound, signIn } from "./errors.ts";
import type { GhRepo, GhUser } from "./github.ts";
import type { GoogleUser } from "./google.ts";
import { upsertRepo, forgetProfile, refreshRecognition } from "./portfolio.ts";

export interface PendingRepo { installation: number | null; account: string; repo: GhRepo }

// ── Sessão ────────────────────────────────────────────────────────
/** `link` é a conta aberta de quem pediu para conectar o GitHub a ela. */
export function signInAs(ctx: Ctx, u: GhUser, pending: PendingRepo[] = [], link?: number): { token: string; viewer: Viewer } {
  const { db } = ctx;
  return db.tx(() => {
    if (link) {
      const taken = db.get("SELECT user_id FROM github_identities WHERE github_id = ?", u.id)?.user_id, mine = db.get("SELECT github_id FROM github_identities WHERE user_id = ?", link)?.github_id;
      if (taken && taken !== link) throw invalid("Esse GitHub já pertence a outra conta do Skyforge. Saia e entre com o GitHub.", "That GitHub account already belongs to another Skyforge account. Sign out and sign in with GitHub.");
      if (mine && mine !== u.id) throw invalid("Sua conta já tem outro GitHub conectado.", "Your account already has another GitHub connected.");
    }
    let id = db.get("SELECT user_id FROM github_identities WHERE github_id = ?", u.id)?.user_id as number | undefined;
    // Login reciclado no GitHub: o antigo dono perde o nome, não a conta. O id numérico é a identidade.
    db.run("UPDATE github_identities SET login = login || '~' || github_id WHERE login = ? AND github_id != ?", u.login, u.id);
    if (id === undefined) {
      id = link ?? newUser(ctx);
      db.run("INSERT INTO github_identities VALUES (?,?,?,?,?,?)", id, u.id, u.login, u.name, u.avatarUrl, now());
      if (link) audit(db, `user:${id}`, "identity.linked", `user:${id}`, "ok", "github");
    } else db.run("UPDATE github_identities SET login = ?, name = ?, avatar_url = ? WHERE user_id = ?", u.login, u.name, u.avatarUrl, id);
    return newSession(ctx, id, pending);
  });
}
function newUser(ctx: Ctx): number {
  // O SQLite reaproveita o número da última linha apagada. A auditoria não apaga nada, então ela diz qual número nunca foi usado.
  const last = ctx.db.get<{ n: number }>("SELECT MAX(COALESCE((SELECT MAX(id) FROM users), 0), COALESCE((SELECT MAX(CAST(SUBSTR(target, 6) AS INTEGER)) FROM audit_log WHERE action = 'account.created'), 0)) AS n")!.n;
  const id = ctx.db.run("INSERT INTO users (id, created_at) VALUES (?,?)", last + 1, now()).id;
  ctx.db.run("INSERT INTO accounts (user_id) VALUES (?)", id);
  audit(ctx.db, `user:${id}`, "account.created", `user:${id}`);
  return id;
}
function newSession(ctx: Ctx, id: number, pending: PendingRepo[] = []) {
  const t = token();
  ctx.db.run("INSERT INTO sessions (token_hash, user_id, expires_at, pending) VALUES (?,?,?,?)", sha256(t), id, later(ctx.commercial.retention.session_days * DAY), pending.length ? seal(ctx.cfg.dataKey, JSON.stringify(pending), sha256(t)) : null);
  audit(ctx.db, `user:${id}`, "session.created", `user:${id}`);
  return { token: t, viewer: viewer(ctx, t)! };
}
/** A identidade é o `sub` do Google. Contas nunca são unidas por e-mail ou nome parecido. */
export function signInWithGoogle(ctx: Ctx, u: GoogleUser, link?: number): { token: string; viewer: Viewer } {
  const { db } = ctx;
  return db.tx(() => {
    let id = db.get("SELECT user_id FROM google_identities WHERE google_sub = ?", u.sub)?.user_id as number | undefined;
    if (link && id !== undefined && id !== link) throw invalid("Esse Google já pertence a outra conta do Skyforge.", "That Google account already belongs to another Skyforge account.");
    if (id === undefined) {
      if (link && db.get("SELECT 1 FROM google_identities WHERE user_id = ?", link)) throw invalid("Sua conta já tem outro Google conectado.", "Your account already has another Google connected.");
      id = link ?? newUser(ctx);
      db.run("INSERT INTO google_identities VALUES (?,?,?,?)", id, u.sub, u.name, now());
      if (link) audit(db, `user:${id}`, "identity.linked", `user:${id}`, "ok", "google");
    } else db.run("UPDATE google_identities SET name = ? WHERE user_id = ?", u.name, id);
    return newSession(ctx, id);
  });
}
export function viewer(ctx: Ctx, t: string | undefined): Viewer | null {
  if (!t) return null;
  const s = ctx.db.get("SELECT s.user_id, COALESCE(i.login, '') AS login, COALESCE(i.name, g.name) AS name, i.avatar_url FROM sessions s LEFT JOIN github_identities i ON i.user_id = s.user_id LEFT JOIN google_identities g ON g.user_id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?", sha256(t), now());
  if (!s) return null;
  const own = ctx.db.get("SELECT id FROM accounts WHERE user_id = ?", s.user_id)!;
  const orgs = ctx.db.all("SELECT a.id, o.name, o.slug, m.role FROM memberships m JOIN organizations o ON o.id = m.org_id JOIN accounts a ON a.org_id = o.id WHERE m.user_id = ? ORDER BY o.name", s.user_id);
  return { userId: s.user_id, login: s.login, name: s.name, avatarUrl: s.avatar_url, isAdmin: !!s.login && ctx.cfg.admins.has(String(s.login).toLowerCase()),
    accounts: [{ id: own.id, kind: "user", name: s.name ?? (s.login || "Conta"), slug: s.login, role: "owner" }, ...orgs.map((o): Account => ({ id: o.id, kind: "org", name: o.name, slug: o.slug, role: o.role }))] };
}
export const signOut = (ctx: Ctx, t: string | undefined) => { if (t) ctx.db.run("DELETE FROM sessions WHERE token_hash = ?", sha256(t)); };

const RANK: Record<Role, number> = { member: 0, admin: 1, owner: 2 };
export function requireAccount(v: Viewer | null, accountId: number, min: Role = "member"): Account {
  if (!v) throw signIn();
  const a = v.accounts.find((x) => x.id === accountId);
  if (!a) throw notFound();                       // não confirma que a conta existe
  if (RANK[a.role] < RANK[min]) throw forbidden();
  return a;
}

// ── Repositórios autorizados ──────────────────────────────────────
export const pendingRepos = (ctx: Ctx, t: string | undefined): PendingRepo[] => {
  const p = t && ctx.db.get("SELECT pending FROM sessions WHERE token_hash = ? AND expires_at > ?", sha256(t), now())?.pending;
  return p ? json(open(ctx.cfg.dataKey, p, sha256(t!)), []) : [];
};
export function grantRepos(ctx: Ctx, v: Viewer, t: string, accountId: number, repoIds: number[], consent: { ai: boolean; osv: boolean }) {
  const acc = requireAccount(v, accountId, "admin");
  const offered = pendingRepos(ctx, t).filter((p) => repoIds.includes(p.repo.id));   // só o que o GitHub confirmou para esta pessoa
  if (!offered.length) throw invalid("Selecione ao menos um repositório da lista autorizada.", "Select at least one repository from the authorized list.");
  const plan = ctx.billing.plan(accountId);
  ctx.db.tx(() => {
    for (const { repo, installation, account } of offered) {
      const id = upsertRepo(ctx, repo);
      ctx.db.run("INSERT INTO repository_grants VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET installation_id=excluded.installation_id, allow_ai=excluded.allow_ai, allow_osv=excluded.allow_osv", accountId, id, installation, +consent.ai, +consent.osv, now());
      if (installation) ctx.db.run("INSERT INTO github_installations VALUES (?,?,?,?) ON CONFLICT DO NOTHING", accountId, installation, account, now());
    }
    const n = ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM repository_grants g JOIN repositories r ON r.id = g.repository_id WHERE g.account_id = ? AND r.is_private = 1", accountId)!.n;
    const passes = ctx.billing.passes(accountId).length;
    if (n > Math.max(plan.limits.private_repositories, 1 + passes)) throw invalid(`O plano ${plan.name.pt} permite ${Math.max(plan.limits.private_repositories, 1 + passes)} repositório(s) privado(s).`, `The ${plan.name.en} plan allows ${Math.max(plan.limits.private_repositories, 1 + passes)} private repository(ies).`);
    ctx.db.run("INSERT INTO consents (user_id, purpose, granted, detail, at) VALUES (?,?,1,?,?)", v.userId, "private_repository_access", JSON.stringify({ repositories: offered.map((o) => o.repo.id), ai: consent.ai, osv: consent.osv }), now());
    audit(ctx.db, `user:${v.userId}`, "repository.granted", `account:${acc.id}`, "ok", `${offered.length}`);
  });
}
export function revokeRepo(ctx: Ctx, v: Viewer, accountId: number, repoId: number) {
  requireAccount(v, accountId, "admin");
  ctx.db.tx(() => {
    if (!ctx.db.run("DELETE FROM repository_grants WHERE account_id = ? AND repository_id = ?", accountId, repoId).changes) throw notFound();
    ctx.db.run("DELETE FROM schedules WHERE account_id = ? AND repository_id = ?", accountId, repoId);
    ctx.db.run("UPDATE assessment_runs SET cancel_requested = 1 WHERE state IN ('queued','running') AND assessment_id IN (SELECT id FROM assessments WHERE account_id = ? AND repository_id = ?)", accountId, repoId);
    ctx.db.run("INSERT INTO consents (user_id, purpose, granted, detail, at) VALUES (?,?,0,?,?)", v.userId, "private_repository_access", JSON.stringify({ repositories: [repoId] }), now());
    audit(ctx.db, `user:${v.userId}`, "repository.revoked", `account:${accountId}`);
  });
}
export function installationRemoved(ctx: Ctx, installation: number, githubRepoIds?: number[]) {
  ctx.db.tx(() => {
    if (githubRepoIds) for (const id of githubRepoIds) ctx.db.run("DELETE FROM repository_grants WHERE installation_id = ? AND repository_id = (SELECT id FROM repositories WHERE github_id = ?)", installation, id);
    else { ctx.db.run("DELETE FROM repository_grants WHERE installation_id = ?", installation); ctx.db.run("DELETE FROM github_installations WHERE installation_id = ?", installation); }
    audit(ctx.db, "github", githubRepoIds ? "installation.repositories_removed" : "installation.deleted", `installation:${installation}`);
  });
}

// ── Organizações ──────────────────────────────────────────────────
export function createOrg(ctx: Ctx, v: Viewer, name: string): string {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  const slug = clean.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (slug.length < 2) throw invalid("Dê um nome com pelo menos duas letras.", "Give it a name with at least two letters.");
  if (v.accounts.filter((a) => a.kind === "org" && a.role === "owner").length >= 5) throw invalid("Cada pessoa pode criar até cinco organizações.", "Each person can create up to five organizations.");
  return ctx.db.tx(() => {
    if (ctx.db.get("SELECT 1 FROM organizations WHERE slug = ?", slug)) throw invalid("Já existe uma organização com esse nome.", "An organization with that name already exists.");
    const id = ctx.db.run("INSERT INTO organizations (slug, name, created_at) VALUES (?,?,?)", slug, clean, now()).id;
    ctx.db.run("INSERT INTO accounts (org_id) VALUES (?)", id);
    ctx.db.run("INSERT INTO memberships VALUES (?,?,'owner')", id, v.userId);
    audit(ctx.db, `user:${v.userId}`, "organization.created", `org:${id}`);
    return slug;
  });
}
export function setMember(ctx: Ctx, v: Viewer, accountId: number, login: string, role: Role | "remove") {
  const me = requireAccount(v, accountId, "admin");
  if (me.kind !== "org") throw invalid("Só organizações têm membros.", "Only organizations have members.");
  if (role !== "remove" && !(role in RANK)) throw invalid("Papel inexistente.", "Unknown role.");
  const org = ctx.db.get("SELECT org_id FROM accounts WHERE id = ?", accountId)!.org_id as number;
  const target = ctx.db.get("SELECT user_id FROM github_identities WHERE login = ?", login.trim().replace(/^@/, ""));
  if (!target) throw invalid("Essa pessoa ainda não entrou no Skyforge. Peça que ela faça o primeiro acesso.", "That person has not signed in to Skyforge yet. Ask them to sign in once.");
  ctx.db.tx(() => {
    const cur = ctx.db.get("SELECT role FROM memberships WHERE org_id = ? AND user_id = ?", org, target.user_id)?.role as Role | undefined;
    if ((cur === "owner" || role === "owner") && me.role !== "owner") throw forbidden();
    if (cur === "owner" && role !== "owner" && ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM memberships WHERE org_id = ? AND role = 'owner'", org)!.n === 1) throw invalid("A organização precisa de ao menos uma pessoa proprietária.", "The organization needs at least one owner.");
    if (role === "remove") ctx.db.run("DELETE FROM memberships WHERE org_id = ? AND user_id = ?", org, target.user_id);
    else {
      const n = ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM memberships WHERE org_id = ?", org)!.n;
      if (!cur && n >= ctx.billing.plan(accountId).limits.members) throw invalid("O plano atual não permite mais membros.", "The current plan does not allow more members.");
      ctx.db.run("INSERT INTO memberships VALUES (?,?,?) ON CONFLICT DO UPDATE SET role = excluded.role", org, target.user_id, role);
    }
    audit(ctx.db, `user:${v.userId}`, role === "remove" ? "member.removed" : "member.set", `org:${org}/user:${target.user_id}`, "ok", role);
  });
}
export const members = (ctx: Ctx, accountId: number) => ctx.db.all("SELECT i.login, i.name, m.role FROM memberships m JOIN accounts a ON a.org_id = m.org_id JOIN github_identities i ON i.user_id = m.user_id WHERE a.id = ? ORDER BY m.role DESC, i.login", accountId);

// ── Perfil público e privacidade ──────────────────────────────────
export function claimProfile(ctx: Ctx, v: Viewer) {
  if (!v.login) throw invalid("Conecte o GitHub para reivindicar o seu perfil.", "Connect GitHub to claim your profile.");
  ctx.db.tx(() => {
    ctx.db.run("DELETE FROM suppressed_logins WHERE login_hash = ?", sha256(v.login.toLowerCase()));
    ctx.db.run("INSERT INTO portfolios (login, name, avatar_url, synced_at, is_demo) VALUES (?,?,?,'1970-01-01',?) ON CONFLICT DO NOTHING", v.login, v.name, v.avatarUrl, +(ctx.cfg.mode === "demo"));
    ctx.db.run("UPDATE portfolios SET user_id = NULL WHERE user_id = ? AND login != ?", v.userId, v.login);
    ctx.db.run("UPDATE portfolios SET user_id = ?, claimed_at = COALESCE(claimed_at, ?) WHERE login = ?", v.userId, now(), v.login);
    ctx.db.run("INSERT INTO consents (user_id, purpose, granted, at) VALUES (?, 'public_profile', 1, ?)", v.userId, now());
    audit(ctx.db, `user:${v.userId}`, "profile.claimed", `user:${v.userId}`);
  });
  refreshRecognition(ctx, v.login);
}
export function updateProfile(ctx: Ctx, v: Viewer, p: { visibility?: string; rankingOptIn?: boolean; statement?: string }) {
  const cur = ctx.db.get("SELECT * FROM portfolios WHERE user_id = ?", v.userId);
  if (!cur) throw invalid("Reivindique seu perfil primeiro.", "Claim your profile first.");
  const vis = p.visibility === "private" ? "private" : p.visibility === "public" ? "public" : cur.visibility;
  const opt = p.rankingOptIn === undefined ? cur.ranking_opt_in : +p.rankingOptIn;
  ctx.db.tx(() => {
    ctx.db.run("UPDATE portfolios SET visibility = ?, ranking_opt_in = ?, statement = ? WHERE user_id = ?", vis, opt, p.statement === undefined ? cur.statement : p.statement.trim().slice(0, 400) || null, v.userId);
    if (opt !== cur.ranking_opt_in) ctx.db.run("INSERT INTO consents (user_id, purpose, granted, at) VALUES (?, 'rankings', ?, ?)", v.userId, opt, now());
    audit(ctx.db, `user:${v.userId}`, "profile.updated", `user:${v.userId}`, "ok", `visibility=${vis} rankings=${opt}`);
  });
  refreshRecognition(ctx, cur.login);
}
export function exportData(ctx: Ctx, v: Viewer) {
  const { db } = ctx;
  const acc = v.accounts.find((a) => a.kind === "user")!.id;
  return { exported_at: now(), identity: db.get("SELECT github_id, login, name, linked_at FROM github_identities WHERE user_id = ?", v.userId) ?? null, google: db.get("SELECT name, linked_at FROM google_identities WHERE user_id = ?", v.userId) ?? null, profile: db.get("SELECT * FROM portfolios WHERE user_id = ?", v.userId) ?? null,
    organizations: v.accounts.filter((a) => a.kind === "org").map((a) => ({ name: a.name, role: a.role })), consents: db.all("SELECT purpose, granted, detail, at FROM consents WHERE user_id = ?", v.userId),
    repositories: db.all("SELECT r.full_name, g.allow_ai, g.allow_osv, g.granted_at FROM repository_grants g JOIN repositories r ON r.id = g.repository_id WHERE g.account_id = ?", acc),
    assessments: db.all("SELECT u.*, r.full_name FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id JOIN repositories r ON r.id = a.repository_id WHERE a.account_id = ?", acc).map((r) => ({ id: r.id, repository: r.full_name, depth: r.depth, commit: r.commit_sha, state: r.state, created_at: r.created_at, report: r.report ? json(open(ctx.cfg.dataKey, r.report, r.id), null) : null })),
    experience: db.all("SELECT event_key, xp, created_at FROM experience_events WHERE login = ?", v.login), orders: db.all("SELECT id, kind, plan, amount_cents, currency, state, created_at FROM orders WHERE account_id = ?", acc),
    credits: db.all("SELECT kind, amount, ref, created_at FROM credit_ledger WHERE account_id = ?", acc), disputes: db.all("SELECT criterion, message, state, resolution, created_at FROM disputes WHERE user_id = ?", v.userId) };
}
export async function deleteAccount(ctx: Ctx, v: Viewer) {
  for (const a of v.accounts) if (a.kind === "org" && a.role === "owner" && ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM memberships m JOIN accounts c ON c.org_id = m.org_id WHERE c.id = ? AND m.role = 'owner'", a.id)!.n === 1) throw invalid(`Você é a única pessoa proprietária de ${a.name}. Transfira a propriedade antes de excluir a conta.`, `You are the only owner of ${a.name}. Transfer ownership before deleting your account.`);
  const acc = v.accounts.find((a) => a.kind === "user")!.id;
  if (ctx.billing.subscription(acc)?.state === "active") await ctx.billing.cancel(acc);
  ctx.db.tx(() => {
    ctx.db.run("UPDATE subscriptions SET state = 'canceled' WHERE account_id = ?", acc);
    ctx.db.run("DELETE FROM assessments WHERE account_id = ?", acc);
    for (const t of ["repository_grants", "github_installations", "schedules"]) ctx.db.run(`DELETE FROM ${t} WHERE account_id = ?`, acc);
    ctx.db.run("DELETE FROM repositories WHERE is_private = 1 AND id NOT IN (SELECT repository_id FROM repository_grants) AND id NOT IN (SELECT repository_id FROM assessments)");
    if (v.login) forgetProfile(ctx, v.login);
    ctx.db.run("DELETE FROM users WHERE id = ?", v.userId);     // pedidos e extrato ficam sem vínculo com a pessoa, por obrigação contábil
    audit(ctx.db, "system", "account.deleted", `user:${v.userId}`);
  });
}
