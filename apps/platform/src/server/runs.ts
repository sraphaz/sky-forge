import { randomUUID } from "node:crypto";
import { attribute, Budget, ENGINE_VERSION, Project, Snapshot, assess, classify, estimate, readTarball, usd, type Assessment, type Depth, type Estimate } from "@sky-forge/engine";
import { open, seal, sha256 } from "./crypto.ts";
import { actorOf, audit, json, type Ctx, type Viewer } from "./context.ts";
import { DAY, later, now, type Row } from "./db.ts";
import { AppError, invalid, notFound, signIn } from "./errors.ts";
import { requireAccount } from "./accounts.ts";
import { GitHubClient, RateLimited } from "./github.ts";
import { refreshRecognition, revalidate } from "./portfolio.ts";

const MAX_ATTEMPTS = 3, RUN_TIMEOUT = 10 * 60_000;

/** Repositório visível para esta conta: público ou explicitamente autorizado por ela. */
export function repoFor(ctx: Ctx, repoId: number, accountId: number | null): Row {
  const r = ctx.db.get("SELECT * FROM repositories WHERE id = ?", repoId);
  const g = accountId ? ctx.db.get("SELECT * FROM repository_grants WHERE account_id = ? AND repository_id = ?", accountId, repoId) : undefined;
  if (!r || (r.is_private && !g)) throw notFound();
  return { ...r, grant: g };
}
async function authFor(ctx: Ctx, repo: Row): Promise<string | undefined> {
  if (!repo.is_private || !(ctx.gh instanceof GitHubClient)) return undefined;
  if (!repo.grant?.installation_id) throw new AppError(403, "no_installation", "A autorização desse repositório não está mais ativa no GitHub.", "The authorization for that repository is no longer active on GitHub.");
  return ctx.gh.installationToken(repo.grant.installation_id, repo.github_id);
}
async function snapshot(ctx: Ctx, repo: Row, sha: string, deep: boolean, signal: AbortSignal): Promise<Snapshot> {
  const auth = await authFor(ctx, repo);
  const [gz, history] = await Promise.all([ctx.gh.tarball(repo.full_name, sha, signal, auth), ctx.gh.history(repo.full_name, deep, auth)]);
  let read;
  try { read = readTarball(gz); } catch { throw new AppError(413, "unreadable", "O conteúdo desse repositório passa do limite analisável.", "That repository's content exceeds the analyzable limit."); }
  const snap = new Snapshot({ fullName: repo.full_name, url: repo.url, description: repo.description, isPrivate: !!repo.is_private, isFork: !!repo.is_fork, archived: !!repo.archived, stars: repo.stars, licenseSpdx: repo.license, topics: json(repo.topics, []), homepage: repo.homepage, createdAt: repo.created_at, pushedAt: repo.pushed_at, history }, sha, read.files, read.truncated);
  // Projetos fora dos mais recentes entram sem papel verificado; a própria análise traz o histórico que faltava.
  if (!repo.is_private && history.contributors) { const a = attribute(repo.owner, { owner: repo.owner, isFork: !!repo.is_fork, contributors: history.contributors }); ctx.db.run("UPDATE contributions SET role = ?, share = ? WHERE login = ? AND repository = ? AND kind = 'owned'", a.role, a.share, repo.owner, repo.full_name); }
  const cls = classify(new Project(snap), new Date());
  ctx.db.run("INSERT INTO repository_snapshots VALUES (?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET collected_at = excluded.collected_at", repo.id, sha, snap.fingerprint, cls.sourceBytes, cls.kind, cls.stage, now());
  return snap;
}
const modelFor = (ctx: Ctx, repo: Row) => (ctx.model && (!repo.is_private || repo.grant?.allow_ai) ? ctx.model.model : "none");

export function enqueue(ctx: Ctx, r: { repositoryId: number; accountId: number | null; depth: Depth; sha: string; model?: string; est?: Estimate }): { id: string; reused: boolean } {
  const { db, methodology: m } = ctx;
  return db.tx(() => {
    db.run("INSERT INTO assessments (account_id, repository_id, created_at) VALUES (?,?,?) ON CONFLICT DO NOTHING", r.accountId, r.repositoryId, now());
    const a = db.get("SELECT id FROM assessments WHERE COALESCE(account_id, 0) = ? AND repository_id = ?", r.accountId ?? 0, r.repositoryId)!.id;
    const known = db.get("SELECT hash FROM methodologies WHERE id = ? AND version = ?", m.id, m.version);
    if (known && known.hash !== m.hash) throw new Error(`Metodologia ${m.version} foi alterada depois de publicada. Crie uma nova versão.`);
    if (!known) db.run("INSERT INTO methodologies VALUES (?,?,?,?)", m.id, m.version, m.hash, now());
    const model = r.model ?? "none";
    const same = db.get("SELECT id FROM assessment_runs WHERE assessment_id = ? AND depth = ? AND commit_sha = ? AND methodology_hash = ? AND engine_version = ? AND model = ? AND state IN ('queued','running','succeeded')", a, r.depth, r.sha, m.hash, ENGINE_VERSION, model);
    if (same) return { id: same.id, reused: true };
    const id = randomUUID();
    db.run("INSERT INTO assessment_runs (id, assessment_id, depth, commit_sha, methodology_version, methodology_hash, engine_version, model, not_before, size_class, max_usd, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", id, a, r.depth, r.sha, m.version, m.hash, ENGINE_VERSION, model, now(), r.est?.sizeClass ?? null, model === "none" ? 0 : r.est?.maxUsd ?? 0, now());
    return { id, reused: false };
  });
}
/** Análise inicial sob demanda. Privada quando o repositório é privado. */
export async function startIndex(ctx: Ctx, v: Viewer | null, repoId: number, accountId: number | null): Promise<string> {
  if (accountId) requireAccount(v, accountId);
  const repo = repoFor(ctx, repoId, accountId);
  const scope = repo.is_private ? accountId : null;
  const plan = ctx.billing.plan(accountId);
  if (v) {
    const today = ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE actor = ? AND action = 'index.requested' AND at > ?", actorOf(v), new Date(Date.now() - DAY).toISOString())!.n;
    if (today >= plan.limits.index_runs_per_day) throw new AppError(429, "daily_limit", "Você atingiu o limite de análises iniciais de hoje.", "You reached today's initial analysis limit.");
  }
  const sha = await ctx.gh.head(repo.full_name, repo.default_branch, await authFor(ctx, repo));
  const { id } = enqueue(ctx, { repositoryId: repo.id, accountId: scope, depth: "index", sha });
  audit(ctx.db, actorOf(v), "index.requested", `run:${id}`);
  return id;
}

export interface Quote { repo: Row; sha: string; est: Estimate; existing: string | null; balance: number; passId: number | null; model: string }
export async function quote(ctx: Ctx, v: Viewer | null, accountId: number, repoId: number): Promise<Quote> {
  requireAccount(v, accountId);
  const repo = repoFor(ctx, repoId, accountId);
  const sha = await ctx.gh.head(repo.full_name, repo.default_branch, await authFor(ctx, repo));
  if (!ctx.db.get("SELECT 1 FROM repository_snapshots WHERE repository_id = ? AND commit_sha = ?", repo.id, sha)) await snapshot(ctx, repo, sha, false, AbortSignal.timeout(120_000));
  const bytes = ctx.db.get("SELECT source_bytes FROM repository_snapshots WHERE repository_id = ? AND commit_sha = ?", repo.id, sha)!.source_bytes as number;
  let est: Estimate;
  try { est = estimate(ctx.commercial, ctx.methodology, bytes, ctx.model?.model); } catch { throw new AppError(413, "too_large", "Esse repositório passa do tamanho atendido pela análise profunda.", "That repository exceeds the size covered by deep analysis."); }
  const model = modelFor(ctx, repo);
  const existing = ctx.db.get("SELECT u.id FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE a.account_id = ? AND a.repository_id = ? AND u.depth = 'deep' AND u.commit_sha = ? AND u.methodology_hash = ? AND u.engine_version = ? AND u.model = ? AND u.state IN ('queued','running','succeeded')", accountId, repo.id, sha, ctx.methodology.hash, ENGINE_VERSION, model)?.id ?? null;
  const order = ctx.commercial.size_classes.map((s) => s.id);
  const pass = ctx.db.all("SELECT * FROM entitlements WHERE account_id = ? AND repository_id = ? AND state = 'available'", accountId, repo.id).find((p) => order.indexOf(p.size_class) >= order.indexOf(est.sizeClass));
  return { repo, sha, est, existing, balance: ctx.billing.balance(accountId), passId: pass?.id ?? null, model };
}
export async function startDeep(ctx: Ctx, v: Viewer | null, accountId: number, repoId: number, pay: "credits" | "pass", confirmedCredits?: number): Promise<{ id: string; reused: boolean }> {
  const q = await quote(ctx, v, accountId, repoId);
  if (q.existing) return { id: q.existing, reused: true };
  const { db, billing } = ctx;
  return db.tx(() => {
    const plan = billing.plan(accountId);
    const active = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE a.account_id = ? AND u.depth = 'deep' AND u.state IN ('queued','running')", accountId)!.n;
    if (active >= plan.limits.concurrent_runs) throw new AppError(429, "concurrency", "Já há análises em andamento nesta conta. Aguarde uma delas terminar.", "This account already has analyses running. Wait for one to finish.");
    const created = enqueue(ctx, { repositoryId: q.repo.id, accountId, depth: "deep", sha: q.sha, model: q.model, est: q.est });
    if (created.reused) return created;
    if (pay === "pass") {
      if (!q.passId || !db.run("UPDATE entitlements SET state = 'used' WHERE id = ? AND state = 'available'", q.passId).changes) throw new AppError(402, "no_pass", "Não há análise avulsa paga para esse repositório.", "There is no paid one-off analysis for that repository.");
      db.run("UPDATE assessment_runs SET entitlement_id = ? WHERE id = ?", q.passId, created.id);
    } else {
      if (!plan.features.includes("deep")) throw new AppError(402, "no_plan", "Créditos fazem parte dos planos Builder e Teams.", "Credits are part of the Builder and Teams plans.");
      // O commit pode ter mudado entre a tela e o clique; ninguém paga mais do que viu.
      if (confirmedCredits !== undefined && q.est.credits > confirmedCredits) throw new AppError(409, "price_changed", `O repositório cresceu e agora consome ${q.est.credits} créditos. Confira e confirme de novo.`, `The repository grew and now takes ${q.est.credits} credits. Review and confirm again.`);
      if (billing.balance(accountId) < q.est.credits) throw new AppError(402, "no_credits", `São necessários ${q.est.credits} créditos e o saldo é ${billing.balance(accountId)}.`, `${q.est.credits} credits are required and the balance is ${billing.balance(accountId)}.`);
      billing.entry(accountId, "reserve", -q.est.credits, created.id);
      db.run("UPDATE assessment_runs SET credits = ? WHERE id = ?", q.est.credits, created.id);
    }
    audit(db, actorOf(v), "deep.started", `run:${created.id}`, "ok", pay);
    return created;
  });
}

// ── Leitura com controle de acesso ─────────────────────────────────
const RUN = "SELECT u.*, a.account_id, a.repository_id, r.full_name, r.owner, r.is_private, r.url AS repo_url, r.description, r.is_demo, p.visibility AS profile_visibility, p.user_id AS owner_user FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id JOIN repositories r ON r.id = a.repository_id LEFT JOIN portfolios p ON p.login = r.owner";
export function canSee(run: Row, v: Viewer | null): boolean {
  if (run.account_id && v?.accounts.some((a) => a.id === run.account_id)) return true;
  if (run.is_private) return false;
  if (run.profile_visibility === "private" && run.owner_user !== v?.userId) return false;
  return run.account_id == null ? run.depth === "index" : !!run.published;
}
export function getRun(ctx: Ctx, id: string, v: Viewer | null): Row {
  const r = ctx.db.get(`${RUN} WHERE u.id = ?`, id);
  if (!r || !canSee(r, v)) throw notFound();
  return r;
}
export const reportOf = (ctx: Ctx, run: Row): Assessment | null => (run.report ? json<Assessment | null>(open(ctx.cfg.dataKey, run.report, run.id), null) : null);
export function latestReport(ctx: Ctx, repoId: number, accountId: number | null, depth: Depth): (Assessment & { runId: string }) | null {
  const r = ctx.db.get("SELECT u.id, u.report FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE a.repository_id = ? AND COALESCE(a.account_id, 0) = ? AND u.depth = ? AND u.state = 'succeeded' ORDER BY u.finished_at DESC, u.rowid DESC LIMIT 1", repoId, accountId ?? 0, depth);
  const a = r && reportOf(ctx, r);
  return a ? { ...a, runId: r!.id } : null;
}
export function history(ctx: Ctx, repoId: number, v: Viewer | null, depth?: Depth) {
  return ctx.db.all(`${RUN} WHERE a.repository_id = ? AND u.state = 'succeeded' ${depth ? "AND u.depth = ?" : ""} ORDER BY u.finished_at, u.rowid`, ...(depth ? [repoId, depth] : [repoId])).filter((r) => canSee(r, v))
    .map((r) => ({ ...r, id: r.id as string, depth: r.depth as Depth, dims: ctx.db.all("SELECT * FROM dimension_scores WHERE run_id = ? ORDER BY dimension", r.id), criteria: ctx.db.all("SELECT * FROM criterion_results WHERE run_id = ?", r.id) }) as Row);
}
export const accountRuns = (ctx: Ctx, accountId: number) => ctx.db.all(`${RUN} WHERE a.account_id = ? ORDER BY u.created_at DESC, u.rowid DESC LIMIT 100`, accountId);

export function cancelRun(ctx: Ctx, id: string, v: Viewer | null) {
  const r = getRun(ctx, id, v);
  if (!r.account_id) throw notFound();
  requireAccount(v, r.account_id);
  if (ctx.db.run("UPDATE assessment_runs SET cancel_requested = 1 WHERE id = ? AND state IN ('queued','running')", id).changes) audit(ctx.db, actorOf(v), "run.cancel_requested", `run:${id}`);
}
/** Só quem comprovou ser titular do repositório publica uma análise profunda sobre ele. */
export function publishRun(ctx: Ctx, id: string, v: Viewer | null, on: boolean) {
  const r = getRun(ctx, id, v);
  if (!v) throw signIn();
  if (r.is_private) throw invalid("Análises de repositórios privados não podem ser publicadas.", "Analyses of private repositories cannot be published.");
  if (r.depth !== "deep" || r.state !== "succeeded" || !r.account_id) throw notFound();
  requireAccount(v, r.account_id, "admin");
  if (String(r.owner).toLowerCase() !== v.login.toLowerCase()) throw invalid("Só a pessoa titular do repositório no GitHub pode publicar a análise.", "Only the repository's owner on GitHub can publish the analysis.");
  ctx.db.run("UPDATE assessment_runs SET published = ? WHERE id = ?", +on, id);
  audit(ctx.db, actorOf(v), on ? "run.published" : "run.unpublished", `run:${id}`);
}
export function dispute(ctx: Ctx, id: string, v: Viewer | null, criterion: string, message: string) {
  if (!v) throw signIn();
  const r = getRun(ctx, id, v);
  const owns = String(r.owner).toLowerCase() === v.login.toLowerCase() || (r.account_id && v.accounts.some((a) => a.id === r.account_id));
  if (!owns) throw invalid("Só quem é titular do repositório ou pediu a análise pode contestá-la.", "Only the repository owner or whoever requested the analysis can dispute it.");
  if (!ctx.db.get("SELECT 1 FROM criterion_results WHERE run_id = ? AND criterion = ?", id, criterion)) throw invalid("Critério inexistente.", "Unknown criterion.");
  const text = message.trim().slice(0, 2000);
  if (text.length < 15) throw invalid("Explique em ao menos uma frase o que está errado e onde está a evidência.", "Explain in at least one sentence what is wrong and where the evidence is.");
  ctx.db.run("INSERT INTO disputes (run_id, criterion, user_id, message, created_at) VALUES (?,?,?,?,?)", id, criterion, v.userId, text, now());
  audit(ctx.db, actorOf(v), "dispute.opened", `run:${id}/${criterion}`);
}
export function resolveDispute(ctx: Ctx, v: Viewer | null, disputeId: number, accept: boolean, resolution: string) {
  if (!v?.isAdmin) throw notFound();
  const d = ctx.db.get("SELECT d.*, r.owner FROM disputes d JOIN assessment_runs u ON u.id = d.run_id JOIN assessments a ON a.id = u.assessment_id JOIN repositories r ON r.id = a.repository_id WHERE d.id = ? AND d.state = 'open'", disputeId);
  if (!d) throw notFound();
  if (resolution.trim().length < 10) throw invalid("Explique a decisão.", "Explain the decision.");
  ctx.db.run("UPDATE disputes SET state = ?, resolution = ?, resolved_at = ? WHERE id = ?", accept ? "accepted" : "rejected", resolution.trim().slice(0, 2000), now(), disputeId);
  audit(ctx.db, actorOf(v), "dispute.resolved", `run:${d.run_id}/${d.criterion}`, "ok", accept ? "accepted" : "rejected");
  refreshRecognition(ctx, d.owner);      // o resultado contestado sai do ranking; o histórico não é reescrito
}

// ── Avaliações recorrentes ────────────────────────────────────────
export function schedule(ctx: Ctx, v: Viewer | null, accountId: number, repoId: number, days: number) {
  requireAccount(v, accountId, "admin");
  repoFor(ctx, repoId, accountId);
  if (days === 0) { ctx.db.run("DELETE FROM schedules WHERE account_id = ? AND repository_id = ?", accountId, repoId); return; }
  if (days !== 7 && days !== 30) throw invalid("Escolha semanal ou mensal.", "Choose weekly or monthly.");
  if (!ctx.billing.plan(accountId).features.includes("recurring")) throw new AppError(402, "no_plan", "Avaliações recorrentes fazem parte do plano Teams.", "Recurring assessments are part of the Teams plan.");
  ctx.db.run("INSERT INTO schedules (account_id, repository_id, every_days, next_at) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET every_days = excluded.every_days, next_at = excluded.next_at", accountId, repoId, days, later(days * DAY));
  audit(ctx.db, actorOf(v), "schedule.set", `account:${accountId}/repo:${repoId}`, "ok", `${days}`);
}
export async function runSchedules(ctx: Ctx) {
  for (const s of ctx.db.all("SELECT * FROM schedules WHERE next_at <= ? LIMIT 5", now())) {
    ctx.db.run("UPDATE schedules SET next_at = ? WHERE id = ?", later(s.every_days * DAY), s.id);
    let result: string;
    try {
      if (!ctx.billing.plan(s.account_id).features.includes("recurring")) result = "no_plan";
      else {
        const system: Viewer = { userId: 0, login: "", name: null, avatarUrl: null, isAdmin: false, accounts: [{ id: s.account_id, kind: "org", name: "", slug: "", role: "member" }] };
        result = (await startDeep(ctx, system, s.account_id, s.repository_id, "credits")).reused ? "unchanged" : "started";
      }
    } catch (e) { result = e instanceof AppError ? e.code : "error"; }
    ctx.db.run("UPDATE schedules SET last_result = ? WHERE id = ?", result, s.id);
  }
}

// ── Execução ──────────────────────────────────────────────────────
function giveBack(ctx: Ctx, run: Row) {
  if (run.credits > 0) ctx.billing.entry(run.account_id, "release", run.credits, run.id);
  if (run.entitlement_id) ctx.db.run("UPDATE entitlements SET state = 'available' WHERE id = ? AND state = 'used'", run.entitlement_id);
}
function finish(ctx: Ctx, run: Row, state: "failed" | "cancelled", error: string | null, stage = state === "failed" ? "failed_transient" : state) {
  ctx.db.tx(() => {
    if (!ctx.db.run("UPDATE assessment_runs SET state = ?, stage = ?, error = ?, finished_at = ?, lease_until = NULL, checkpoint = NULL WHERE id = ? AND state IN ('queued','running')", state, stage, error, now(), run.id).changes) return;
    giveBack(ctx, run);
    audit(ctx.db, "worker", `run.${state}`, `run:${run.id}`, state === "failed" ? "error" : "ok", error ?? undefined);
  });
}
export async function execute(ctx: Ctx, runId: string): Promise<void> {
  const { db } = ctx;
  const run = db.get(`${RUN} WHERE u.id = ?`, runId)!;
  const ctl = new AbortController();
  const poll = setInterval(() => { if (db.get("SELECT cancel_requested AS c FROM assessment_runs WHERE id = ?", runId)?.c !== 0) ctl.abort(new Error("cancelled")); }, 500);
  const signal = AbortSignal.any([ctl.signal, AbortSignal.timeout(RUN_TIMEOUT)]);
  const progress = (stage: string, d: object = {}) => db.run("UPDATE assessment_runs SET stage = ?, progress = ? WHERE id = ?", stage, JSON.stringify(d), runId);
  let budget: Budget | undefined;
  const spent = () => { if (budget) db.run("UPDATE assessment_runs SET spent_usd = ?, tokens = ? WHERE id = ?", run.spent_usd + budget.usage.usd, run.tokens + budget.usage.inputTokens + budget.usage.outputTokens, runId); };
  try {
    if (run.cancel_requested) throw new Error("cancelled");
    progress("collect");
    const repo = repoFor(ctx, run.repository_id, run.account_id);       // a autorização é conferida de novo na hora de executar
    const snap = await snapshot(ctx, repo, run.commit_sha, run.depth === "deep", signal);
    const saved = json<Record<string, unknown>>(run.checkpoint ? open(ctx.cfg.dataKey, run.checkpoint, runId) : "{}", {});
    const size = ctx.commercial.size_classes.find((s) => s.id === run.size_class);
    const useModel = run.depth === "deep" && run.model !== "none" && ctx.model?.model === run.model ? ctx.model : null;
    if (useModel) budget = new Budget(useModel.model, Math.max(0, run.max_usd - run.spent_usd), (i, o) => usd(ctx.commercial, useModel.model, i, o));
    const allowOsv = run.depth === "deep" && ctx.vulnerabilities && (!repo.is_private || repo.grant?.allow_osv);
    const a = await assess(snap, {
      methodology: ctx.methodology, depth: run.depth, signal, checkpoint: saved, ...(useModel && budget ? { provider: useModel, budget } : {}), ...(allowOsv ? { vulnerabilities: ctx.vulnerabilities! } : {}),
      ...(size ? { tokensInPerAgent: size.tokens_in_per_agent, tokensOutPerAgent: size.tokens_out_per_agent } : {}),
      onStage: (s, d) => progress(s, d),
      onCheckpoint: (agent, out) => { saved[agent] = out; db.run("UPDATE assessment_runs SET checkpoint = ? WHERE id = ?", seal(ctx.cfg.dataKey, JSON.stringify(saved), runId), runId); spent(); },
    });
    spent();
    const body = JSON.stringify(a);
    db.tx(() => {
      const ok = db.run("UPDATE assessment_runs SET state = 'succeeded', stage = 'done', report = ?, report_hash = ?, index_score = ?, coverage = ?, finished_at = ?, lease_until = NULL, checkpoint = NULL WHERE id = ? AND state = 'running' AND cancel_requested = 0", repo.is_private ? seal(ctx.cfg.dataKey, body, runId) : body, sha256(body), a.aggregate.score, a.aggregate.coverage, now(), runId).changes;
      if (!ok) throw new Error("cancelled");
      for (const d of a.dimensions) db.run("INSERT INTO dimension_scores VALUES (?,?,?,?,?)", runId, d.dimension, d.score, d.coverage, d.confidence);
      for (const c of a.criteria) db.run("INSERT INTO criterion_results VALUES (?,?,?,?,?,?)", runId, c.criterionId, c.status, c.score, c.confidence, c.origin);
      if (run.credits > 0) ctx.billing.entry(run.account_id, "capture", 0, runId);     // a reserva vira consumo definitivo
      audit(db, "worker", "run.succeeded", `run:${runId}`, "ok", `${a.usage.calls} chamadas, US$ ${a.usage.usd.toFixed(4)}`);
    });
    if (run.depth === "index" && !repo.is_private) refreshRecognition(ctx, repo.owner);
  } catch (e) {
    spent();
    if (ctl.signal.aborted || (e as Error).message === "cancelled") return finish(ctx, run, "cancelled", null);
    if (e instanceof RateLimited) { db.run("UPDATE assessment_runs SET state = 'queued', stage = 'waiting', not_before = ?, attempts = attempts - 1, lease_until = NULL WHERE id = ? AND state = 'running'", later(Math.min(e.waitMs, 3_600_000) + 5000), runId); return; }
    const permanent = e instanceof AppError && e.status < 500;
    if (permanent || run.attempts >= MAX_ATTEMPTS) return finish(ctx, run, "failed", e instanceof AppError ? e.message : "A análise falhou por um erro interno.", permanent ? "failed_permanent" : "failed_transient");
    console.error(`[run ${runId}] tentativa ${run.attempts}:`, e);
    db.run("UPDATE assessment_runs SET state = 'queued', stage = 'retrying', not_before = ?, lease_until = NULL WHERE id = ? AND state = 'running'", later(2000 * 4 ** (run.attempts - 1)), runId);
  } finally { clearInterval(poll); }
}
export class Worker {
  #ctx: Ctx; #active = new Set<Promise<void>>(); #timer: NodeJS.Timeout | undefined; #max: number; #lastDaily = 0; #lastSchedule = 0;
  constructor(ctx: Ctx, max = 2) { this.#ctx = ctx; this.#max = max; }
  claim(): string | null {
    const { db } = this.#ctx;
    return db.tx(() => {
      for (const r of db.all("SELECT u.id, u.attempts, u.credits, u.entitlement_id, a.account_id FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id WHERE u.state = 'running' AND u.lease_until < ?", now())) r.attempts >= MAX_ATTEMPTS ? finish(this.#ctx, r, "failed", "A análise foi interrompida repetidas vezes.") : db.run("UPDATE assessment_runs SET state = 'queued', lease_until = NULL WHERE id = ?", r.id);
      const next = db.get("SELECT id FROM assessment_runs WHERE state = 'queued' AND not_before <= ? ORDER BY depth, created_at, rowid LIMIT 1", now());   // 'deep' < 'index'
      if (!next) return null;
      db.run("UPDATE assessment_runs SET state = 'running', attempts = attempts + 1, started_at = COALESCE(started_at, ?), lease_until = ? WHERE id = ?", now(), later(RUN_TIMEOUT + 60_000), next.id);
      return next.id as string;
    });
  }
  tick() {
    while (this.#active.size < this.#max) {
      const id = this.claim();
      if (!id) break;
      const p = execute(this.#ctx, id).catch((e) => console.error(`[run ${id}]`, e)).finally(() => this.#active.delete(p));
      this.#active.add(p);
    }
    if (Date.now() - this.#lastSchedule > 60_000) { this.#lastSchedule = Date.now(); runSchedules(this.#ctx).catch((e) => console.error("[agenda]", e)); }
    if (Date.now() - this.#lastDaily > 6 * 3_600_000) { this.#lastDaily = Date.now(); retention(this.#ctx); void revalidate(this.#ctx).catch((e) => console.error("[revalidate]", e)); }
  }
  start() {
    // Um processo por banco (ADR-0010): quem estava em execução quando o servidor caiu volta para a fila.
    this.#ctx.db.run("UPDATE assessment_runs SET lease_until = '1970-01-01' WHERE state = 'running'");
    this.#timer = setInterval(() => { try { this.tick(); } catch (e) { console.error("[worker]", e); } }, 400);
    this.#timer.unref();
  }
  async drain() { for (;;) { this.tick(); if (!this.#active.size) return; await Promise.race(this.#active); } }
  stop() { clearInterval(this.#timer); }
}
export function retention(ctx: Ctx) {
  const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString(), r = ctx.commercial.retention;
  ctx.db.tx(() => {
    ctx.db.run("UPDATE assessment_runs SET report = NULL WHERE report IS NOT NULL AND finished_at < ? AND assessment_id IN (SELECT a.id FROM assessments a JOIN repositories r ON r.id = a.repository_id WHERE r.is_private = 1)", ago(r.private_evidence_days));
    ctx.db.run("DELETE FROM assessment_runs WHERE state IN ('failed','cancelled') AND finished_at < ?", ago(r.finished_job_days));
    ctx.db.run("DELETE FROM sessions WHERE expires_at < ?", now());
    ctx.db.run("DELETE FROM http_cache WHERE fetched_at < ?", ago(2));
  });
  ctx.billing.expireDue();
}
