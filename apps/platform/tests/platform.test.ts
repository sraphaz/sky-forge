import assert from "node:assert/strict";
import { test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { ProviderError, type ModelProvider } from "@sky-forge/engine";
import { claimProfile, createOrg, deleteAccount, exportData, grantRepos, installationRemoved, requireAccount, revokeRepo, setMember, signInAs, signInWithGoogle, updateProfile, viewer } from "../src/server/accounts.ts";
import { SandboxProvider } from "../src/server/billing.ts";
import { open, seal } from "../src/server/crypto.ts";
import { Db } from "../src/server/db.ts";
import { GitHubClient, RateLimited, parseTarget } from "../src/server/github.ts";
import { GoogleClient } from "../src/server/google.ts";
import { GET as githubCallback } from "../src/pages/auth/callback.ts";
import { GET as githubAuth } from "../src/pages/auth/github.ts";
import { plan } from "../src/pages/analises/[id]/exportar.[format].ts";
import { AppError } from "../src/server/errors.ts";
import { indexProfile, indexRepository, profile, ranking, revalidate, upsertRepo, withdraw } from "../src/server/portfolio.ts";
import { cancelRun, dispute, getRun, history, latestReport, publishRun, quote, reportOf, resolveDispute, retention, runSchedules, schedule, startDeep, startIndex } from "../src/server/runs.ts";
import { ROOT, orderOf, pay, setup } from "./helpers.ts";

const code = (c: string) => (e: unknown) => (e as { code?: string }).code === c;
function route(url: string, locals: Record<string, unknown>, jar = new Map<string, string>()) {
  return {
    jar,
    c: {
      locals,
      url: new URL(url),
      cookies: {
        get: (name: string) => jar.has(name) ? { value: jar.get(name)! } : undefined,
        set: (name: string, value: string) => { jar.set(name, value); },
        delete: (name: string) => { jar.delete(name); },
      },
      redirect: (location: string, status = 302) => ({ location, status }),
    },
  };
}
async function claimed(names = ["demo-ana", "demo-bia", "demo-caio"]) {
  const s = setup();
  const people = Object.fromEntries(names.map((n) => [n, s.login(n)]));
  for (const n of names) { claimProfile(s.ctx, people[n]!.v); await indexProfile(s.ctx, n, null); }
  await s.worker.drain();
  return { ...s, people };
}
async function subscribe(s: Awaited<ReturnType<typeof claimed>>, name = "demo-ana") {
  const id = orderOf(await s.ctx.billing.checkout(s.people[name]!.acc, { kind: "subscription", plan: "builder" }));
  assert.equal(pay(s.ctx, id), "applied");
  return id;
}

test("entrada do GitHub: aceita login e URL, recusa o que não for perfil", () => {
  assert.deepEqual(parseTarget("https://github.com/Demo-Ana/"), { login: "Demo-Ana" });
  assert.deepEqual(parseTarget("@ana/projeto.git"), { login: "ana", repo: "ana/projeto" });
  for (const bad of ["", "a b", "../etc", "ana/..", "https://evil.test/ana", "-ana", "a".repeat(40)]) assert.equal(parseTarget(bad), null, bad);
});
test("jornada do Index: portfólio, papéis, competências e nada para forks", async () => {
  const s = setup();
  await indexProfile(s.ctx, "demo-ana", null);
  await s.worker.drain();
  const p = profile(s.ctx, "demo-ana", null);
  assert.equal(p.claimed, false);
  assert.equal(p.progress, null);
  assert.deepEqual(Object.fromEntries(p.owned.map((o) => [o.repository.split("/")[1], o.role])), { "horta-do-bairro": "maintainer", "medidas-de-campo": "author", "leitor-de-editais": "author", "framework-popular": "fork" });
  assert.equal(p.owned.find((o) => o.role === "fork")!.report, null);
  assert.ok(p.competences.length >= 5);
  assert.ok(!JSON.stringify(p).includes("atlas-interno"), "repositório privado vazou no perfil público");
});
test("rankings: voluntários, só análise inicial, coorte mínima", async () => {
  const s = await claimed();
  assert.equal(ranking(s.ctx, "engineering").cohorts.length, 0);
  for (const p of Object.values(s.people)) updateProfile(s.ctx, p.v, { rankingOptIn: true });
  const lib = ranking(s.ctx, "engineering").cohorts.find((c) => c.id.startsWith("library"))!;
  assert.equal(lib.open, true);
  assert.equal(lib.entries.at(-1)!.full_name, "demo-caio/calendario-lunar", "2.100 estrelas não ajudam");
  updateProfile(s.ctx, s.people["demo-ana"]!.v, { rankingOptIn: false });
  assert.ok(!ranking(s.ctx, "engineering").cohorts.some((c) => c.entries.some((e) => e.login === "demo-ana")));
});
test("assinar e pagar análise profunda não muda ranking, XP nem nível", async () => {
  const s = await claimed();
  for (const p of Object.values(s.people)) updateProfile(s.ctx, p.v, { rankingOptIn: true });
  const snap = () => JSON.stringify([s.ctx.db.all("SELECT theme, repository_id, score FROM ranking_entries ORDER BY 1,2"), s.ctx.db.all("SELECT login, event_key, xp FROM experience_events ORDER BY 1,2")]);
  const before = snap();
  await subscribe(s);
  await startDeep(s.ctx, s.people["demo-ana"]!.v, s.people["demo-ana"]!.acc, s.repoId("demo-ana/medidas-de-campo"), "credits");
  await s.worker.drain();
  assert.equal(snap(), before);
});
test("XP: repetir a análise não concede de novo; melhorar o projeto concede", async () => {
  const s = await claimed();
  const xp = () => s.ctx.db.get<{ n: number }>("SELECT SUM(xp) AS n FROM experience_events WHERE login = 'demo-ana'")!.n;
  const a = xp(), id = s.repoId("demo-ana/horta-do-bairro"), v = s.people["demo-ana"]!.v;
  await startIndex(s.ctx, v, id, null); await s.worker.drain();
  assert.equal(xp(), a);
  s.gh.advance("demo-ana/horta-do-bairro");
  await startIndex(s.ctx, v, id, null); await s.worker.drain();
  assert.ok(xp() > a);
  const h = history(s.ctx, id, v, "index");
  assert.equal(h.length, 2);
  assert.ok(h[1]!.dims.find((d: any) => d.dimension === "A").score > h[0]!.dims.find((d: any) => d.dimension === "A").score);
});

test("créditos: reserva, consumo, extrato imutável e reaproveitamento sem nova cobrança", async () => {
  const s = await claimed(); await subscribe(s);
  const { v, acc } = s.people["demo-ana"]!, id = s.repoId("demo-ana/horta-do-bairro");
  assert.equal(s.ctx.billing.balance(acc), 5);
  const first = await startDeep(s.ctx, v, acc, id, "credits");
  assert.equal(s.ctx.billing.balance(acc), 4);
  const again = await startDeep(s.ctx, v, acc, id, "credits");
  assert.deepEqual(again, { id: first.id, reused: true });
  await s.worker.drain();
  assert.deepEqual(await startDeep(s.ctx, v, acc, id, "credits"), { id: first.id, reused: true });
  assert.equal(s.ctx.billing.balance(acc), 4);
  assert.throws(() => s.ctx.db.run("UPDATE credit_ledger SET amount = 999"), /só aceita novos/);
  assert.throws(() => s.ctx.db.run("DELETE FROM credit_ledger"), /só aceita novos/);
  assert.throws(() => s.ctx.db.run("UPDATE assessment_runs SET index_score = 100 WHERE id = ?", first.id), /imutável/);
});
test("sem plano ou sem saldo, nada é executado; aumento de preço exige nova confirmação", async () => {
  const s = await claimed();
  const { v, acc } = s.people["demo-ana"]!, id = s.repoId("demo-ana/horta-do-bairro");
  await assert.rejects(startDeep(s.ctx, v, acc, id, "credits"), code("no_plan"));
  await assert.rejects(startDeep(s.ctx, v, acc, id, "pass"), code("no_pass"));
  await subscribe(s);
  await assert.rejects(startDeep(s.ctx, v, acc, id, "credits", 0), code("price_changed"));
  s.ctx.billing.entry(acc, "expire", -5, "teste");
  await assert.rejects(startDeep(s.ctx, v, acc, id, "credits"), code("no_credits"));
  assert.equal(s.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM assessment_runs WHERE depth = 'deep'")!.n, 0, "execução órfã após recusa");
});
test("falha e cancelamento devolvem créditos e passe", async () => {
  const s = await claimed(); await subscribe(s);
  const { v, acc } = s.people["demo-ana"]!, id = s.repoId("demo-ana/horta-do-bairro");
  const r = await startDeep(s.ctx, v, acc, id, "credits");
  cancelRun(s.ctx, r.id, v); await s.worker.drain();
  assert.equal(getRun(s.ctx, r.id, v).state, "cancelled");
  assert.equal(s.ctx.billing.balance(acc), 5);
  const order = orderOf(await s.ctx.billing.checkout(acc, { kind: "one_off", repositoryId: id, sizeClass: "S" }));
  pay(s.ctx, order);
  const p = await startDeep(s.ctx, v, acc, id, "pass");
  const real = s.gh.tarball.bind(s.gh);
  s.gh.tarball = async () => { throw new Error("rede"); };
  for (let i = 0; i < 3; i++) { s.ctx.db.run("UPDATE assessment_runs SET not_before = '2000-01-01' WHERE id = ?", p.id); await s.worker.drain(); }
  s.gh.tarball = real;
  assert.equal(getRun(s.ctx, p.id, v).state, "failed");
  assert.equal(s.ctx.billing.passes(acc).length, 1);
});
test("limite do GitHub adia a execução sem gastar tentativa", async () => {
  const s = setup(); await indexProfile(s.ctx, "demo-bia", null);
  s.gh.tarball = async () => { throw new RateLimited(60_000); };
  await s.worker.drain();
  for (const r of s.ctx.db.all("SELECT * FROM assessment_runs")) assert.deepEqual([r.state, r.attempts, r.not_before > new Date().toISOString()], ["queued", 0, true]);
});
test("retomada: agente já pago não é chamado de novo e o gasto acumula", async () => {
  let calls = 0, down = true;
  const model: ModelProvider = { model: "claude-sonnet-5-6", async complete() { calls++; if (down && calls > 2) throw new ProviderError("401", false); return { json: { results: [] }, inputTokens: 1000, outputTokens: 100 }; } };
  const s = setup({ model }); const p = s.login("demo-ana"); await indexProfile(s.ctx, "demo-ana", null); await s.worker.drain();
  pay(s.ctx, orderOf(await s.ctx.billing.checkout(p.acc, { kind: "subscription", plan: "builder" })));
  const r = await startDeep(s.ctx, p.v, p.acc, s.repoId("demo-ana/medidas-de-campo"), "credits");
  await s.worker.drain();
  const run = getRun(s.ctx, r.id, p.v);
  assert.equal(run.state, "succeeded");
  assert.ok(run.spent_usd > 0 && run.spent_usd <= run.max_usd);
  assert.equal(run.checkpoint, null);
  down = false;
});

test("webhook: assinatura, duplicidade, valor divergente e reenvio após erro", async () => {
  const s = await claimed();
  const { acc } = s.people["demo-ana"]!;
  const id = orderOf(await s.ctx.billing.checkout(acc, { kind: "subscription", plan: "builder" }));
  const p = s.ctx.provider as SandboxProvider;
  const e = { id: "evt_x", type: "payment.succeeded" as const, orderId: id, amountCents: 7900, currency: "BRL" };
  const { body, signature } = p.sign(e);
  assert.throws(() => s.ctx.billing.webhook(body, "0".repeat(64)), code("bad_signature"));
  assert.throws(() => s.ctx.billing.webhook(body, null), code("bad_signature"));
  const cheap = p.sign({ ...e, amountCents: 1 });
  assert.throws(() => s.ctx.billing.webhook(cheap.body, cheap.signature), code("amount_mismatch"));
  assert.equal(s.ctx.billing.balance(acc), 0);
  assert.equal(s.ctx.billing.webhook(body, signature), "applied", "o mesmo evento pode ser reenviado depois de um erro");
  assert.equal(s.ctx.billing.webhook(body, signature), "duplicate");
  assert.equal(pay(s.ctx, id), "ignored");
  assert.equal(s.ctx.billing.balance(acc), 5);
});
test("assinatura: renovação expira a sobra, cancelamento encerra, reembolso anula o passe", async () => {
  const s = await claimed(); const id = await subscribe(s);
  const { acc } = s.people["demo-ana"]!, b = s.ctx.billing;
  const next = new Date(Date.now() + 30 * 86_400_000).toISOString();
  assert.equal(pay(s.ctx, id, "subscription.renewed", { periodStart: next }), "applied");
  assert.equal(pay(s.ctx, id, "subscription.renewed", { periodStart: next }), "ignored");
  assert.equal(b.balance(acc), 5);
  await b.cancel(acc);
  assert.equal(b.plan(acc).id, "builder", "o ciclo pago continua valendo");
  assert.equal(pay(s.ctx, id, "subscription.canceled"), "applied");
  assert.equal(b.plan(acc).id, "free");
  assert.equal(b.balance(acc), 0);
  const one = orderOf(await b.checkout(acc, { kind: "one_off", repositoryId: s.repoId("demo-ana/horta-do-bairro"), sizeClass: "S" }));
  pay(s.ctx, one); pay(s.ctx, one, "payment.refunded");
  assert.equal(b.passes(acc).length, 0);
});

test("privado: exige seleção explícita, fica isolado e cifrado", async () => {
  const s = await claimed(); await subscribe(s);
  const ana = s.people["demo-ana"]!, bia = s.people["demo-bia"]!, gid = 910003;
  assert.throws(() => grantRepos(s.ctx, bia.v, bia.token, bia.acc, [gid], { ai: false, osv: false }), /Selecione/);
  grantRepos(s.ctx, ana.v, ana.token, ana.acc, [gid], { ai: false, osv: false });
  const id = s.repoId("demo-ana/atlas-interno");
  await assert.rejects(quote(s.ctx, bia.v, bia.acc, id), code("not_found"));
  await assert.rejects(quote(s.ctx, bia.v, ana.acc, id), code("not_found"));
  await assert.rejects(startIndex(s.ctx, bia.v, id, bia.acc), code("not_found"));
  const r = await startDeep(s.ctx, ana.v, ana.acc, id, "credits"); await s.worker.drain();
  const run = getRun(s.ctx, r.id, ana.v);
  assert.equal(run.state, "succeeded");
  assert.ok(run.report.startsWith("sealed:") && !run.report.includes("README"));
  assert.ok(reportOf(s.ctx, run)!.criteria.length > 0);
  assert.throws(() => getRun(s.ctx, r.id, bia.v), code("not_found"));
  assert.throws(() => getRun(s.ctx, r.id, null), code("not_found"));
  assert.throws(() => publishRun(s.ctx, r.id, ana.v, true), /privados/);
  assert.equal(s.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ranking_entries WHERE repository_id = ?", id)!.n, 0);
  revokeRepo(s.ctx, ana.v, ana.acc, id);
  await assert.rejects(quote(s.ctx, ana.v, ana.acc, id), code("not_found"));
});
test("autorização removida durante a fila impede a leitura do repositório", async () => {
  const s = await claimed(); await subscribe(s);
  const ana = s.people["demo-ana"]!;
  grantRepos(s.ctx, ana.v, ana.token, ana.acc, [910003], { ai: false, osv: false });
  const r = await startDeep(s.ctx, ana.v, ana.acc, s.repoId("demo-ana/atlas-interno"), "credits");
  installationRemoved(s.ctx, 77);
  let read = false; const real = s.gh.tarball.bind(s.gh); s.gh.tarball = (...a) => { read = true; return real(...a); };
  await s.worker.drain();
  assert.equal(read, false);
  assert.equal(getRun(s.ctx, r.id, ana.v).state, "failed");
  assert.equal(s.ctx.billing.balance(ana.acc), 5);
});
test("IA só recebe código privado com consentimento", async () => {
  let calls = 0;
  const model: ModelProvider = { model: "claude-sonnet-5-6", async complete() { calls++; return { json: { results: [] }, inputTokens: 1, outputTokens: 1 }; } };
  const s = setup({ model }); const a = s.login("demo-ana");
  pay(s.ctx, orderOf(await s.ctx.billing.checkout(a.acc, { kind: "subscription", plan: "builder" })));
  grantRepos(s.ctx, a.v, a.token, a.acc, [910003], { ai: false, osv: false });
  await startDeep(s.ctx, a.v, a.acc, s.repoId("demo-ana/atlas-interno"), "credits"); await s.worker.drain();
  assert.equal(calls, 0);
});
test("análise profunda pública é privada até a pessoa titular publicar", async () => {
  const s = await claimed(); await subscribe(s, "demo-bia");
  const bia = s.people["demo-bia"]!, ana = s.people["demo-ana"]!;
  const r = await startDeep(s.ctx, bia.v, bia.acc, s.repoId("demo-ana/medidas-de-campo"), "credits"); await s.worker.drain();
  assert.throws(() => getRun(s.ctx, r.id, ana.v), code("not_found"));
  assert.throws(() => publishRun(s.ctx, r.id, bia.v, true), /titular/);
  await subscribe(s);
  const own = await startDeep(s.ctx, ana.v, ana.acc, s.repoId("demo-ana/medidas-de-campo"), "credits"); await s.worker.drain();
  publishRun(s.ctx, own.id, ana.v, true);
  assert.ok(getRun(s.ctx, own.id, null));
});
test("organização: papéis, Teams, limites e agenda", async () => {
  const s = await claimed();
  const ana = s.people["demo-ana"]!, bia = s.people["demo-bia"]!;
  createOrg(s.ctx, ana.v, "Cooperativa Raiz");
  const org = ana.v.accounts[1]!.id;
  await assert.rejects(s.ctx.billing.checkout(org, { kind: "subscription", plan: "builder" }), /Equipe/);
  assert.throws(() => setMember(s.ctx, ana.v, org, "demo-bia", "member"), /plano atual/);
  pay(s.ctx, orderOf(await s.ctx.billing.checkout(org, { kind: "subscription", plan: "teams" })));
  setMember(s.ctx, ana.v, org, "demo-bia", "member");
  assert.throws(() => requireAccount(bia.v, org, "admin"), code("forbidden"));
  assert.throws(() => setMember(s.ctx, bia.v, org, "demo-bia", "owner"), code("forbidden"));
  assert.throws(() => setMember(s.ctx, ana.v, org, "demo-ana", "remove"), /ao menos uma/);
  const id = s.repoId("demo-ana/horta-do-bairro");
  schedule(s.ctx, ana.v, org, id, 7);
  s.ctx.db.run("UPDATE schedules SET next_at = '2000-01-01'");
  await runSchedules(s.ctx); await s.worker.drain();
  assert.equal(s.ctx.db.get("SELECT last_result AS r FROM schedules")!.r, "started");
  assert.ok(latestReport(s.ctx, id, org, "deep"));
  assert.throws(() => schedule(s.ctx, ana.v, ana.acc, id, 7), code("no_plan"));
  await assert.rejects(deleteAccount(s.ctx, ana.v), /única pessoa/);
});
test("contestação aceita tira o resultado do ranking sem reescrever o histórico", async () => {
  const s = await claimed();
  const ana = s.people["demo-ana"]!, caio = s.people["demo-caio"]!;
  updateProfile(s.ctx, ana.v, { rankingOptIn: true });
  const repo = s.repoId("demo-ana/medidas-de-campo"), run = latestReport(s.ctx, repo, null, "index")!;
  const n = () => s.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ranking_entries WHERE repository_id = ?", repo)!.n;
  assert.ok(n() > 0);
  assert.throws(() => dispute(s.ctx, run.runId, s.people["demo-bia"]!.v, "A1", "Os testes estão em outra pasta."), /titular/);
  dispute(s.ctx, run.runId, ana.v, "A1", "Os testes de integração ficam em outro repositório.");
  assert.throws(() => resolveDispute(s.ctx, ana.v, 1, true, "aceita porque sim"), code("not_found"));
  resolveDispute(s.ctx, caio.v, 1, true, "O critério não reconhece esse arranjo.");
  assert.equal(n(), 0);
  const { runId: _, ...same } = latestReport(s.ctx, repo, null, "index")!; const { runId: __, ...orig } = run;
  assert.deepEqual(same, orig);
});
test("privacidade: ocultar, exportar, excluir e não ser reindexado", async () => {
  const s = await claimed(); await subscribe(s);
  const ana = s.people["demo-ana"]!;
  const run = latestReport(s.ctx, s.repoId("demo-ana/horta-do-bairro"), null, "index")!.runId;
  updateProfile(s.ctx, ana.v, { visibility: "private" });
  assert.throws(() => profile(s.ctx, "demo-ana", null), code("not_found"));
  assert.throws(() => getRun(s.ctx, run, null), code("not_found"));
  const data = exportData(s.ctx, ana.v);
  assert.ok(data.consents.length && data.orders.length && data.credits.length);
  await deleteAccount(s.ctx, ana.v);
  assert.equal(viewer(s.ctx, ana.token), null);
  await assert.rejects(indexProfile(s.ctx, "Demo-Ana", null), code("opted_out"));
  const dump = JSON.stringify(["users", "github_identities", "portfolios", "sessions", "consents", "experience_events", "assessment_runs"].map((t) => s.ctx.db.all(`SELECT * FROM ${t}`)));
  assert.ok(!dump.includes("demo-ana"));
});
test("retenção apaga evidência privada e mantém a nota", async () => {
  const s = await claimed(); await subscribe(s);
  const ana = s.people["demo-ana"]!;
  grantRepos(s.ctx, ana.v, ana.token, ana.acc, [910003], { ai: false, osv: false });
  const r = await startDeep(s.ctx, ana.v, ana.acc, s.repoId("demo-ana/atlas-interno"), "credits"); await s.worker.drain();
  s.ctx.db.run("UPDATE assessment_runs SET finished_at = '2020-01-01' WHERE id = ?", r.id);
  retention(s.ctx);
  const run = getRun(s.ctx, r.id, ana.v);
  assert.equal(run.report, null);
  assert.ok(s.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM dimension_scores WHERE run_id = ?", r.id)!.n === 8);
});
test("cifra autenticada: relatório não abre em outro contexto nem adulterado", () => {
  const k = Buffer.alloc(32, 1), c = seal(k, "segredo", "run-1");
  assert.equal(open(k, c, "run-1"), "segredo");
  assert.throws(() => open(k, c, "run-2"));
  assert.throws(() => open(k, c.slice(0, -6) + "AAAAA=", "run-1"));
});

test("cliente GitHub: ETag, limite de consultas, token mínimo e nada privado em cache", async () => {
  const db = new Db(":memory:", `${ROOT}/apps/platform/migrations`);
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const seen: { url: string; init: RequestInit }[] = [];
  let mode = "ok";
  const f = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    if (mode === "limit") return new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 120) } });
    if ((init.headers as Record<string, string>)["if-none-match"]) return new Response(null, { status: 304 });
    if (url.includes("access_tokens")) return Response.json({ token: "ghs_x" }, { status: 201 });
    return Response.json({ sha: "a".repeat(40), id: 1, login: "ana", type: "User" }, { headers: { etag: '"1"' } });
  }) as unknown as typeof fetch;
  const gh = new GitHubClient(db, { appId: "1", privateKey, slug: "s", clientId: "c", clientSecret: "x" }, f);
  await gh.user("ana"); await gh.user("ana");
  assert.equal(seen.length, 1);
  db.run("UPDATE http_cache SET fetched_at = '2020-01-01'");
  assert.equal((await gh.user("ana")).login, "ana");
  assert.equal((seen[1]!.init.headers as Record<string, string>)["if-none-match"], '"1"');
  await gh.installationToken(5, 42);
  assert.deepEqual(JSON.parse(String(seen[2]!.init.body)), { repository_ids: [42], permissions: { contents: "read", metadata: "read" } });
  await gh.head("ana/privado", "main", "ghs_x");
  assert.equal(db.get<{ n: number }>("SELECT COUNT(*) AS n FROM http_cache WHERE url LIKE '%privado%'")!.n, 0);
  const denied = new GitHubClient(db, {}, (async (url: string) => url.includes("/issues") ? new Response("{}", { status: 403 }) : Response.json([])) as unknown as typeof fetch);
  const h = await denied.history("ana/privado", true, "ghs_x");
  assert.deepEqual([h.contributors, h.issues], [[], undefined], "sem permissão de issues a análise continua");
  mode = "limit";
  await assert.rejects(gh.user("bia"), (e) => e instanceof RateLimited && e.waitMs > 60_000);
});
test("cobrança: reabrir o mesmo pagamento e evento atrasado de pedido antigo", async () => {
  const s = await claimed(); const { acc } = s.people["demo-ana"]!, b = s.ctx.billing;
  const first = await b.checkout(acc, { kind: "subscription", plan: "builder" });
  assert.equal(await b.checkout(acc, { kind: "subscription", plan: "builder" }), first, "mesmo pedido, não um segundo");
  pay(s.ctx, orderOf(first)); pay(s.ctx, orderOf(first), "subscription.canceled");
  const second = orderOf(await b.checkout(acc, { kind: "subscription", plan: "builder" })); assert.notEqual(second, orderOf(first)); pay(s.ctx, second);
  assert.equal(b.balance(acc), 5);
  pay(s.ctx, orderOf(first), "payment.refunded"); pay(s.ctx, orderOf(first), "subscription.canceled");
  assert.equal(b.balance(acc), 5, "créditos novos intactos"); assert.equal(b.plan(acc).id, "builder");
});
test("privacidade: repositório que deixa de ser público sai do ar ao atualizar e na conferência periódica", async () => {
  const s = await claimed(), id = s.repoId("demo-ana/horta-do-bairro"), { db } = s.ctx;
  const visible = () => db.get("SELECT is_private FROM repositories WHERE id = ?", id)!.is_private === 0 && !!db.get("SELECT 1 FROM assessments WHERE repository_id = ? AND account_id IS NULL", id);
  assert.ok(visible());
  const repos = s.gh.repos.bind(s.gh), repo = s.gh.repo.bind(s.gh);
  s.gh.repos = async (l) => (await repos(l)).filter((r) => r.fullName !== "demo-ana/horta-do-bairro");
  db.run("UPDATE portfolios SET synced_at = '2020-01-01T00:00:00Z'"); await indexProfile(s.ctx, "demo-ana", null);
  assert.ok(!visible()); assert.ok(!db.get("SELECT 1 FROM ranking_entries WHERE repository_id = ?", id));
  s.gh.repos = repos; db.run("UPDATE portfolios SET synced_at = '2020-01-01T00:00:00Z'"); await indexProfile(s.ctx, "demo-ana", null); await s.worker.drain(); assert.ok(visible(), "voltou a ser público");
  s.gh.repo = async (f) => { if (f === "demo-ana/horta-do-bairro") throw new AppError(404, "github_not_found", "", ""); return repo(f); };
  db.run("UPDATE repositories SET synced_at = '2020-01-01T00:00:00Z' WHERE id = ?", id); assert.equal(await revalidate(s.ctx), 1); assert.ok(!visible());
});
test("retirada limpa o cache público, e renomear mantém o projeto no perfil", async () => {
  const s = await claimed(), { db } = s.ctx, id = s.repoId("demo-ana/horta-do-bairro"), r = await s.gh.repo("demo-ana/horta-do-bairro");
  db.run("INSERT INTO http_cache VALUES ('/repos/demo-ana/horta-do-bairro', NULL, '{}', '2026-01-01T00:00:00Z')");
  upsertRepo(s.ctx, { ...r, fullName: "demo-ana/horta-nova" }); assert.ok(profile(s.ctx, "demo-ana", null).owned.some((o) => o.repository === "demo-ana/horta-nova" && o.report));
  upsertRepo(s.ctx, r); withdraw(s.ctx, id); assert.ok(!db.get("SELECT 1 FROM http_cache WHERE url LIKE '/repos/demo-ana/horta%'"));
});
test("falha permanente para de ser repetida no mesmo commit", async () => {
  const s = setup(); await indexProfile(s.ctx, "demo-bia", null); await s.worker.drain();
  const queued = () => s.ctx.db.get("SELECT COUNT(*) AS n FROM assessment_runs WHERE state = 'queued'")!.n;
  for (let i = 0; i < 3; i++) { s.ctx.db.run("UPDATE assessment_runs SET state = 'failed', finished_at = '2020-01-01T00:00:00Z'"); await indexProfile(s.ctx, "demo-bia", null); assert.equal(queued() > 0, i < 2, String(i)); }
});
test("busca: repositório de organização e nova tentativa depois de falha", async () => {
  const s = setup(); const name = await indexRepository(s.ctx, "demo-ana/horta-do-bairro", null); await s.worker.drain();
  assert.equal(name, "demo-ana/horta-do-bairro"); assert.ok(s.ctx.db.get("SELECT 1 FROM assessment_runs WHERE state = 'succeeded'"));
  await indexProfile(s.ctx, "demo-bia", null); await s.worker.drain();
  const run = s.ctx.db.get("SELECT u.id FROM assessment_runs u JOIN assessments a ON a.id = u.assessment_id JOIN repositories r ON r.id = a.repository_id WHERE r.owner = 'demo-bia' LIMIT 1")!;
  s.ctx.db.run("UPDATE assessment_runs SET state = 'failed', finished_at = '2020-01-01T00:00:00Z' WHERE id = ?", run.id);
  await indexProfile(s.ctx, "demo-bia", null); assert.ok(s.ctx.db.get("SELECT 1 FROM assessment_runs WHERE state = 'queued'"));
});

test("avulsa vira desconto no Pro: uma vez, com teto, dentro do prazo e só se continua paga", async () => {
  const s = await claimed(), { acc } = s.people["demo-ana"]!, b = s.ctx.billing, id = s.repoId("demo-ana/horta-do-bairro");
  const amount = (o: string) => s.ctx.db.get("SELECT amount_cents AS n, discount_cents AS d FROM orders WHERE id = ?", o)!;
  const buy = async (size: string) => { const o = orderOf(await b.checkout(acc, { kind: "one_off", repositoryId: id, sizeClass: size })); pay(s.ctx, o); return o; };
  const sub = async () => orderOf(await b.checkout(acc, { kind: "subscription", plan: "builder" }));
  assert.equal(b.upgradeCredit(acc), null);
  const one = await buy("XL"); assert.equal(amount(one).n, 9900); assert.equal(b.upgradeCredit(acc)!.cents, 4900, "teto do desconto");
  s.ctx.db.run("UPDATE orders SET paid_at = '2026-01-01T00:00:00Z' WHERE id = ?", one); assert.equal(b.upgradeCredit(acc), null, "fora do prazo");
  s.ctx.db.run("UPDATE orders SET paid_at = ? WHERE id = ?", new Date().toISOString(), one);
  const first = await sub(); assert.deepEqual({ ...amount(first) }, { n: 3000, d: 4900 });
  pay(s.ctx, one, "payment.refunded"); assert.equal(b.upgradeCredit(acc), null, "compra devolvida não vale desconto");
  assert.throws(() => pay(s.ctx, first), code("discount_expired"));
  s.ctx.db.run("UPDATE orders SET state = 'paid' WHERE id = ?", one); assert.equal(pay(s.ctx, first), "applied"); assert.equal(b.balance(acc), 5);
  pay(s.ctx, first, "subscription.canceled"); const again = await sub(); assert.deepEqual({ ...amount(again) }, { n: 7900, d: 0 }, "o desconto vale uma vez");
});
test("Google: confere emissor, destino, prazo e nonce; pede só o nome", async () => {
  const claims = { iss: "https://accounts.google.com", aud: "cid", exp: Date.now() / 1000 + 600, nonce: "n", sub: "g1", name: "Ana" };
  let c: object = claims, body = "";
  const g = new GoogleClient({ clientId: "cid", clientSecret: "x" }, (async (_: string, i: RequestInit) => { body = String(i.body); return Response.json({ id_token: `h.${Buffer.from(JSON.stringify(c)).toString("base64url")}.s` }); }) as unknown as typeof fetch);
  assert.deepEqual(await g.exchange("code", "v", "n", "http://x/r"), { sub: "g1", name: "Ana" }); assert.match(body, /code_verifier=v/);
  assert.equal(new URL(g.authorizeUrl("s", "n", "c", "http://x/r")).searchParams.get("scope"), "openid profile");
  for (const bad of [{ iss: "https://evil.test" }, { aud: "outro" }, { exp: 1 }, { nonce: "z" }, { sub: "" }]) { c = { ...claims, ...bad }; await assert.rejects(g.exchange("code", "v", "n", "http://x/r"), code("oauth_failed"), JSON.stringify(bad)); }
  assert.equal(new GoogleClient({}).ready, false);
});
test("Google e GitHub na mesma conta: conecta, volta pela mesma porta e nunca toma a conta de outro", async () => {
  const s = setup(), g = signInWithGoogle(s.ctx, { sub: "g1", name: "Ana G" }), v = () => viewer(s.ctx, g.token)!;
  assert.deepEqual([v().login, v().name, v().isAdmin, v().accounts.length], ["", "Ana G", false, 1]);
  assert.throws(() => claimProfile(s.ctx, v()), /Conecte o GitHub/);
  assert.equal(signInWithGoogle(s.ctx, { sub: "g1", name: "Ana G" }).viewer.userId, v().userId);
  const ana = { id: 501, login: "ana-real", name: "Ana", avatarUrl: null, bio: null }, bia = { ...ana, id: 502, login: "bia-real" };
  const other = signInAs(s.ctx, bia); assert.throws(() => signInAs(s.ctx, bia, [], v().userId), /outra conta/);
  signInAs(s.ctx, ana, [], v().userId); assert.equal(v().login, "ana-real"); assert.equal(signInAs(s.ctx, ana).viewer.userId, v().userId, "as duas portas levam à mesma conta");
  assert.throws(() => signInAs(s.ctx, { ...ana, id: 503, login: "terceira" }, [], v().userId), /outro GitHub/);
  assert.throws(() => signInWithGoogle(s.ctx, { sub: "g1", name: null }, other.viewer.userId), /outra conta/);
  signInWithGoogle(s.ctx, { sub: "g2", name: "Bia" }, other.viewer.userId);
  const lone = signInWithGoogle(s.ctx, { sub: "g3", name: null }); assert.ok(exportData(s.ctx, lone.viewer).google); await deleteAccount(s.ctx, lone.viewer);
  assert.equal(s.ctx.db.get("SELECT COUNT(*) AS n FROM google_identities")!.n, 2); assert.notEqual(signInWithGoogle(s.ctx, { sub: "g3", name: null }).viewer.userId, lone.viewer.userId);
});
test("instalar o GitHub pela conta Google já vincula a mesma pessoa", async () => {
  const s = setup();
  const google = signInWithGoogle(s.ctx, { sub: "g-install", name: "Ana G" });
  const gh = new GitHubClient(s.ctx.db, { clientId: "cid", clientSecret: "secret", appId: "1", privateKey: "key", slug: "skyforge" });
  const install = route("http://localhost/auth/github?instalar=1", { ctx: { ...s.ctx, gh }, viewer: google.viewer });
  const start = githubAuth(install.c as never) as unknown as { location: string };
  assert.match(start.location, /installations\/new/);
  assert.equal(JSON.parse(install.jar.get("sky_oauth")!).link, google.viewer.userId);
  const bounce = route("http://localhost/auth/callback?state=saved&installation_id=1", { ctx: { ...s.ctx, gh }, sessionToken: google.token, viewer: google.viewer }, new Map([["sky_oauth", JSON.stringify({ state: "saved", verifier: "proof", link: google.viewer.userId, back: "/conta" })]]));
  const next = await githubCallback(bounce.c as never) as unknown as { location: string };
  assert.match(next.location, /login\/oauth\/authorize/);
  const saved = JSON.parse(bounce.jar.get("sky_oauth")!);
  assert.equal(saved.link, google.viewer.userId);
  assert.equal(saved.back, "/conta/repositorios");
});
test("saldo legado em créditos vira análises antes de gastar e no extrato", async () => {
  const s = setup();
  const ana = s.login("demo-ana");
  await indexProfile(s.ctx, "demo-ana", null);
  await s.worker.drain();
  const repoId = s.repoId("demo-ana/horta-do-bairro");
  s.ctx.db.run("INSERT INTO orders (id, account_id, kind, plan, amount_cents, currency, commercial_version, state, provider, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", "ord_legacy", ana.acc, "subscription", "builder", 7900, "BRL", "2026-12-1", "paid", "sandbox", "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z");
  s.ctx.db.run("INSERT INTO subscriptions (account_id, plan, state, period_start, period_end, order_id) VALUES (?,?,'active',?,?,?)", ana.acc, "builder", "2026-12-01T00:00:00.000Z", "2099-12-31T00:00:00.000Z", "ord_legacy");
  s.ctx.db.run("INSERT INTO assessments (account_id, repository_id, created_at) VALUES (?,?,?) ON CONFLICT DO NOTHING", ana.acc, repoId, "2026-12-01T00:00:00.000Z");
  const assessmentId = s.ctx.db.get<{ id: number }>("SELECT id FROM assessments WHERE account_id = ? AND repository_id = ?", ana.acc, repoId)!.id;
  s.ctx.db.run("INSERT INTO assessment_runs (id, assessment_id, depth, commit_sha, methodology_version, methodology_hash, engine_version, model, not_before, size_class, credits, max_usd, created_at, state) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", "run_legacy", assessmentId, "deep", "legacy", s.ctx.methodology.version, s.ctx.methodology.hash, "legacy", "none", "2026-12-01T00:00:00.000Z", "M", 12, 0, "2026-12-01T00:00:00.000Z", "succeeded");
  s.ctx.db.run("INSERT INTO credit_ledger (account_id, amount, kind, ref, created_at) VALUES (?,?,?,?,?)", ana.acc, 60, "grant", "ord_legacy:2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z");
  s.ctx.db.run("INSERT INTO credit_ledger (account_id, amount, kind, ref, created_at) VALUES (?,?,?,?,?)", ana.acc, -12, "reserve", "run_legacy", "2026-12-02T00:00:00.000Z");
  assert.equal(s.ctx.billing.balance(ana.acc), 4);
  assert.deepEqual(s.ctx.billing.ledger(ana.acc).map((row) => row.amount), [-1, 5]);
  s.ctx.billing.entry(ana.acc, "reserve", -1, "run_new");
  assert.equal(s.ctx.billing.balance(ana.acc), 3);
});
test("plano para o Cursor: itens em ordem, com onde olhar, sem trechos do repositório", async () => {
  const s = await claimed(); await subscribe(s); const { v, acc } = s.people["demo-ana"]!;
  const r = await startDeep(s.ctx, v, acc, s.repoId("demo-ana/horta-do-bairro"), "credits"); await s.worker.drain();
  const a = reportOf(s.ctx, getRun(s.ctx, r.id, v))!, md = plan({ ...a, repository: "ana/<b>x</b>" }, s.ctx.methodology, "pt", true);
  assert.equal(md.match(/^- \[ \] /gm)!.length, a.recommendations.length); assert.match(md, /Pronto quando/); assert.match(md, /Onde olhar: `/); assert.ok(!md.includes("<b>"));
  for (const e of a.criteria.flatMap((c) => c.evidence)) if (e.excerpt && e.excerpt.length > 25) assert.ok(!md.includes(e.excerpt), e.excerpt);
});
