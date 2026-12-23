import type { APIContext, APIRoute } from "astro";
import { claimProfile, createOrg, deleteAccount, grantRepos, requireAccount, revokeRepo, setMember, signInAs, signOut, updateProfile } from "../../server/accounts.ts";
import { SandboxProvider } from "../../server/billing.ts";
import { audit, type Viewer } from "../../server/context.ts";
import { token } from "../../server/crypto.ts";
import { DAY } from "../../server/db.ts";
import { DEMO_PEOPLE, DemoGitHub } from "../../server/demo.ts";
import { AppError, invalid, notFound, signIn } from "../../server/errors.ts";
import { SESSION, cookieOpts, flash, limit, safePath } from "../../server/http.ts";
import { indexProfile } from "../../server/portfolio.ts";
import { cancelRun, dispute, publishRun, quote, repoFor, resolveDispute, schedule, startDeep, startIndex } from "../../server/runs.ts";

interface A { c: APIContext; f: FormData; s: (k: string) => string; n: (k: string) => number; v: Viewer; back: string }
type Out = string | void;    // caminho de destino; vazio volta para a página de origem
const must = (v: Viewer | null): Viewer => { if (!v) throw signIn(); return v; };
/** Em modo live o sandbox não vende: daria créditos com custo real de IA sem pagamento. */
const sales = (c: APIContext, v: Viewer) => { if (c.locals.ctx.cfg.mode === "live" && !v.isAdmin) throw new AppError(403, "sales_closed", "As vendas ainda não estão abertas.", "Sales are not open yet."); };
const say = (c: APIContext, pt: string, en: string) => flash(c, "ok", c.locals.t(pt, en));

const ACTIONS: Record<string, (a: A) => Promise<Out> | Out> = {
  "entrar-demo": ({ c, s, back }) => {
    const { ctx } = c.locals, u = DEMO_PEOPLE.find((p) => p.login === s("login"));
    if (ctx.cfg.mode !== "demo" || !(ctx.gh instanceof DemoGitHub) || !u) throw notFound();
    const r = signInAs(ctx, u, ctx.gh.privateRepos(u.login).map((repo) => ({ installation: 77, account: u.login, repo })));
    c.cookies.set(SESSION, r.token, cookieOpts(c, (ctx.commercial.retention.session_days * DAY) / 1000));
    return back;
  },
  sair: ({ c }) => { signOut(c.locals.ctx, c.locals.sessionToken); c.cookies.delete(SESSION, { path: "/" }); return "/"; },
  "perfil-reivindicar": async ({ c, v }) => { claimProfile(c.locals.ctx, v); await indexProfile(c.locals.ctx, v.login, v); say(c, "Perfil reivindicado. Agora você controla o que aparece.", "Profile claimed. You now control what is shown."); return `/p/${v.login}`; },
  "perfil-atualizar-dados": async ({ c, v }) => { if (!v.login) throw invalid("Conecte o GitHub primeiro.", "Connect GitHub first."); await indexProfile(c.locals.ctx, v.login, v); say(c, "Dados do GitHub conferidos.", "GitHub data checked."); return `/p/${v.login}`; },
  "perfil-salvar": ({ c, v, s, f }) => { updateProfile(c.locals.ctx, v, { visibility: s("visibilidade"), rankingOptIn: f.has("rankings"), statement: s("declaracao") }); say(c, "Perfil salvo.", "Profile saved."); },
  "conta-excluir": async ({ c, v, s }) => {
    if (s("confirmar").trim().toLowerCase() !== (v.login.toLowerCase() || "excluir")) throw invalid("A confirmação não confere.", "The confirmation does not match.");
    await deleteAccount(c.locals.ctx, v); c.cookies.delete(SESSION, { path: "/" }); say(c, "Conta e perfil excluídos.", "Account and profile deleted."); return "/";
  },
  "repo-autorizar": ({ c, v, f, n }) => { grantRepos(c.locals.ctx, v, c.locals.sessionToken!, n("conta"), f.getAll("repo").map(Number), { ai: f.has("ia"), osv: f.has("osv") }); say(c, "Repositórios autorizados.", "Repositories authorized."); },
  "repo-revogar": ({ c, v, n }) => { revokeRepo(c.locals.ctx, v, n("conta"), n("repo")); say(c, "Acesso retirado.", "Access withdrawn."); },
  "analise-inicial": async ({ c, n }) => { limit(c, "index", 20); const id = await startIndex(c.locals.ctx, c.locals.viewer, n("repo"), null); const r = c.locals.ctx.db.get("SELECT state FROM assessment_runs WHERE id = ?", id)!; r.state === "succeeded" ? say(c, "O commit atual já foi analisado. O resultado é este.", "The current commit was already analyzed. This is the result.") : say(c, "Raio-x iniciado.", "X-ray started."); },
  "analise-iniciar": async ({ c, v, n, s }) => { const r = await startDeep(c.locals.ctx, v, n("conta"), n("repo"), s("pagar") === "pass" ? "pass" : "credits", s("creditos") ? n("creditos") : undefined); return `/analises/${r.id}`; },
  "analise-cancelar": ({ c, v, s }) => cancelRun(c.locals.ctx, s("run"), v),
  "analise-publicar": ({ c, v, s }) => { const on = s("publicar") === "1"; publishRun(c.locals.ctx, s("run"), v, on); on ? say(c, "Análise publicada.", "Analysis published.") : say(c, "Análise despublicada.", "Analysis unpublished."); },
  contestar: ({ c, v, s }) => { limit(c, "dispute", 10); dispute(c.locals.ctx, s("run"), v, s("criterio"), s("mensagem")); say(c, "Contestação enviada. A decisão aparecerá nesta página.", "Dispute sent. The decision will appear on this page."); },
  "contestacao-resolver": ({ c, v, n, s }) => { resolveDispute(c.locals.ctx, v, n("id"), s("aceitar") === "1", s("resolucao")); say(c, "Decisão registrada.", "Decision recorded."); },
  assinar: ({ c, v, n, s }) => { sales(c, v); requireAccount(v, n("conta"), "admin"); return c.locals.ctx.billing.checkout(n("conta"), { kind: "subscription", plan: s("plano") }); },
  "comprar-avulsa": async ({ c, v, n }) => {
    sales(c, v); requireAccount(v, n("conta"), "admin");
    const q = await quote(c.locals.ctx, v, n("conta"), n("repo"));     // o preço vem do servidor, nunca do formulário
    if (q.existing) return `/analises/${q.existing}`;
    return c.locals.ctx.billing.checkout(n("conta"), { kind: "one_off", repositoryId: q.repo.id, sizeClass: q.est.sizeClass });
  },
  "assinatura-cancelar": async ({ c, v, n }) => { requireAccount(v, n("conta"), "admin"); await c.locals.ctx.billing.cancel(n("conta")); audit(c.locals.ctx.db, `user:${v.userId}`, "subscription.cancel_requested", `account:${n("conta")}`); say(c, "Assinatura cancelada. O plano vale até o fim do ciclo pago.", "Subscription cancelled. The plan lasts until the end of the paid cycle."); },
  "sandbox-pagar": ({ c, v, s }) => {
    sales(c, v);
    const { ctx } = c.locals, p = ctx.provider;
    if (!(p instanceof SandboxProvider)) throw notFound();
    const o = ctx.billing.order(s("pedido"), v.accounts.filter((a) => a.role !== "member").map((a) => a.id)), ok = s("resultado") === "ok";
    // Mesmo caminho de um provedor real: evento assinado, entregue ao webhook.
    const e = p.sign({ id: `evt_${token(12)}`, type: ok ? "payment.succeeded" : "payment.failed", orderId: o.id, amountCents: o.amount_cents, currency: o.currency });
    ctx.billing.webhook(e.body, e.signature);
    ok ? say(c, "Pagamento simulado aprovado.", "Simulated payment approved.") : flash(c, "error", c.locals.t("Pagamento simulado recusado. Nada foi liberado.", "Simulated payment declined. Nothing was released."));
  },
  "org-criar": ({ c, v, s }) => `/org/${createOrg(c.locals.ctx, v, s("nome"))}`,
  "org-membro": ({ c, v, n, s }) => { setMember(c.locals.ctx, v, n("conta"), s("login"), s("papel") as "member"); say(c, "Equipe atualizada.", "Team updated."); },
  agenda: ({ c, v, n }) => { schedule(c.locals.ctx, v, n("conta"), n("repo"), n("dias")); say(c, "Agenda salva.", "Schedule saved."); },
  "demo-novo-commit": ({ c, n }) => { const { ctx } = c.locals; if (!(ctx.gh instanceof DemoGitHub)) throw notFound(); ctx.gh.advance(repoFor(ctx, n("repo"), null).full_name) ? say(c, "Novo commit fictício criado. Reanalise para ver a evolução.", "New fictional commit created. Reanalyze to see progress.") : say(c, "Este projeto fictício já está na última versão.", "This fictional project is already at its latest version."); },
};
const PUBLIC = new Set(["entrar-demo", "sair", "analise-inicial", "demo-novo-commit"]);

export const POST: APIRoute = async (c) => {
  const run = Object.hasOwn(ACTIONS, c.params.name!) ? ACTIONS[c.params.name!]! : null;
  if (!run) throw notFound();
  const f = await c.request.formData(), s = (k: string) => { const x = f.get(k); return typeof x === "string" ? x : ""; };
  const back = safePath(s("back"), "/");
  try {
    const v = PUBLIC.has(c.params.name!) ? (c.locals.viewer as Viewer) : must(c.locals.viewer);
    return c.redirect((await run({ c, f, s, n: (k) => { const x = Number(s(k)); if (!Number.isInteger(x)) throw invalid("Formulário inválido.", "Invalid form."); return x; }, v, back })) ?? back, 303);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    if (e.status === 401) return c.redirect(`/entrar?volta=${encodeURIComponent(back)}`, 303);
    flash(c, "error", c.locals.t(e.message, e.en));
    return c.redirect(back, 303);
  }
};
