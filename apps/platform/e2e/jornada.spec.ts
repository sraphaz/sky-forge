import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SKY_SHOTS;
async function check(page: Page, name: string, full = true) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name}: rolagem horizontal`).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
}
const signIn = async (page: Page, who: string, back = "/conta") => { await page.goto(`/entrar?volta=${back}`); await page.getByRole("button", { name: `Entrar como ${who}` }).click(); };
const finished = async (page: Page, url: string) => { await expect(async () => { await page.goto(url); await expect(page.getByText(/raio-x em andamento|Um novo raio-x está em andamento/)).toHaveCount(0); }).toPass({ timeout: 40_000 }); };

test.describe.configure({ mode: "serial" });

test("visitante: landing, busca, perfil e projeto com evidência", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/"); await check(page, "01-landing");
  await page.getByLabel("Perfil ou repositório do GitHub").fill("https://github.com/demo-ana"); await page.getByRole("button", { name: "Analisar" }).click();
  await expect(page).toHaveURL(/\/p\/demo-ana/); await finished(page, "/p/demo-ana");
  await expect(page.getByText("Perfil não reivindicado")).toBeVisible(); await expect(page.getByRole("img", { name: /Radar de competências/ })).toBeVisible();
  await check(page, "02-perfil");
  await page.getByRole("link", { name: "horta-do-bairro" }).first().click();
  await expect(page.getByText("Este é o raio-x.")).toBeVisible(); await expect(page.getByText("Sem índice geral")).toBeVisible();
  await page.locator("#A5 summary").click(); await expect(page.locator("#A5 .ev a").first()).toHaveAttribute("href", /github\.com\/demo-ana\/horta-do-bairro\/blob\/[0-9a-f]{40}\/src\/api\/server\.ts#L\d+/);
  await check(page, "03-projeto-inicial");
  await page.locator("#A5").getByRole("link", { name: "Ver a proveniência completa" }).click(); await expect(page.getByText(/deterministic:A5@/).first()).toBeVisible(); await check(page, "04-evidencias");
  await page.goto("/buscar?q=../../etc"); await expect(page.getByRole("alert")).toContainText("Informe um perfil");
  expect(errors).toEqual([]);
});

test("reivindica, participa de rankings e vê níveis e conquistas", async ({ browser }) => {
  for (const who of ["demo-bia", "demo-caio", "demo-ana"]) {
    const c = await browser.newContext(); const page = await c.newPage();
    await signIn(page, who, `/p/${who}`); if (await page.getByRole("button", { name: "Reivindicar perfil" }).count()) await page.getByRole("button", { name: "Reivindicar perfil" }).click(); else { await page.goto("/conta/perfil"); await page.getByRole("button", { name: "Reivindicar perfil" }).click(); }
    await expect(page.getByRole("status").first()).toContainText("Perfil reivindicado"); await finished(page, `/p/${who}`);
    await page.goto("/conta/perfil"); await page.getByLabel(/Participar dos rankings/).check(); await page.getByRole("button", { name: "Salvar" }).click(); await expect(page.getByRole("status")).toContainText("Perfil salvo");
    if (who === "demo-ana") {
      await check(page, "05-conta-perfil");
      await page.goto("/p/demo-ana"); await expect(page.getByRole("heading", { name: "Trajetória" })).toBeVisible(); await expect(page.locator("#sky-card svg")).toHaveAttribute("aria-label", /nível \d+/); await page.waitForTimeout(1500);
      const badge = await page.request.get("/api/card/demo-ana.svg"); expect(badge.headers()["content-type"]).toContain("image/svg+xml"); expect(await badge.text()).toContain("Exemplo fictício"); expect((await page.request.get("/api/card/ninguem-aqui.svg")).status()).toBe(404); await check(page, "06-perfil-reivindicado");
      await page.goto("/p/demo-ana/evolucao"); await check(page, "07-niveis-conquistas");
      await page.goto("/rankings"); await check(page, "08-rankings"); await page.goto("/rankings/engineering"); await expect(page.getByRole("cell", { name: /demo-ana\/medidas-de-campo/ })).toBeVisible(); await check(page, "09-ranking-tema");
      await page.goto("/explorar?proposito=1"); await check(page, "10-explorar"); await page.goto("/comparar?a=demo-ana&b=demo-bia"); await expect(page).toHaveURL(/\/juntos\?/); await expect(page.getByRole("heading", { name: /pode levar a/ })).toHaveCount(2); await page.waitForTimeout(2000); await check(page, "11-juntos"); await page.goto("/metodologia"); await check(page, "12-metodologia");
    }
    await c.close();
  }
});

test("compra avulsa, acompanha, recebe relatório, melhora e compara", async ({ page }) => {
  await signIn(page, "demo-ana", "/r/demo-ana/horta-do-bairro");
  await page.getByRole("link", { name: "Fazer a análise completa" }).click(); await expect(page.getByRole("cell", { name: "1 análise" })).toBeVisible(); await check(page, "13-custo");
  await page.getByRole("button", { name: /Comprar esta análise por/ }).click(); await expect(page.getByRole("heading", { name: "Pagamento simulado" })).toBeVisible(); await check(page, "14-pagamento-simulado");
  await page.getByRole("button", { name: "Simular recusa" }).click(); await expect(page.getByRole("alert")).toContainText("Nada foi liberado");
  await page.getByRole("button", { name: "Simular pagamento aprovado" }).click(); await page.getByRole("link", { name: "Continuar para a análise" }).click();
  await page.getByRole("button", { name: "Usar a análise que você comprou" }).click(); await expect(page).toHaveURL(/\/analises\//); await expect(page.getByText("Ler o commit no GitHub")).toBeVisible(); await check(page, "15-monitoramento");
  await expect(page.getByRole("heading", { name: "O que melhorar primeiro" })).toBeVisible({ timeout: 20_000 }); await check(page, "16-relatorio");
  const url = page.url();
  const cur = await page.request.get(`${url}/exportar.plano`); expect(cur.headers()["content-disposition"]).toContain("plano.md"); expect(await cur.text()).toContain("Leia o PLANO.md"); await expect(page.getByRole("link", { name: "Levar o plano ao Cursor" })).toBeVisible();
  const md = await page.request.get(`${url}/exportar.md`); expect(await md.text()).toContain("Dados de demonstração"); expect((await (await page.request.get(`${url}/exportar.json`)).json()).demonstration).toBe(true);
  // Mesmo commit: reaproveita, sem cobrar.
  await page.getByRole("link", { name: "Reavaliar após melhorias" }).click(); await expect(page.getByText("Este commit já foi analisado")).toBeVisible();
  await page.goto("/planos"); await check(page, "17-planos"); await page.getByRole("button", { name: /Assinar por R\$\s30 no primeiro mês/ }).click(); await page.getByRole("button", { name: "Simular pagamento aprovado" }).click(); await page.getByRole("link", { name: "Ver plano e saldo" }).click(); await expect(page.getByRole("heading", { name: "5 análises" })).toBeVisible();
  await page.goto("/r/demo-ana/horta-do-bairro"); await page.getByRole("button", { name: "Simular um novo commit" }).click(); await page.getByRole("link", { name: "Analisar de novo depois das mudanças" }).click(); await page.getByRole("button", { name: "Usar 1 análise do saldo" }).click();
  await expect(page.getByRole("heading", { name: /Índice geral|Sem índice geral/ })).toBeVisible({ timeout: 20_000 }); await check(page, "18-relatorio-apos-melhorias");
  await page.goto("/r/demo-ana/horta-do-bairro/historico?tipo=profunda"); await expect(page.getByRole("heading", { name: "O que mudou na última análise" })).toBeVisible(); await check(page, "19-historico");
  await page.goto("/conta/creditos"); await expect(page.getByRole("heading", { name: "4 análises" })).toBeVisible(); await check(page, "20-creditos"); await page.goto("/conta"); await check(page, "21-conta");
  const other = await page.context().browser()!.newContext(); const p2 = await other.newPage(); const res = await p2.goto(url); expect(res!.status()).toBe(404); await other.close();
});

test("repositório privado: escolha explícita, isolamento e revogação", async ({ page, browser }) => {
  await signIn(page, "demo-ana", "/conta/repositorios"); await page.getByLabel("demo-ana/atlas-interno").check(); await check(page, "22-repositorios"); await page.getByRole("button", { name: "Autorizar selecionados" }).click(); await expect(page.getByRole("status")).toContainText("autorizados");
  await page.getByRole("link", { name: "Ver custo da análise" }).click(); const priv = page.url(); await page.getByRole("button", { name: "Usar 1 análise do saldo" }).click(); await expect(page.getByRole("heading", { name: "O que melhorar primeiro" })).toBeVisible({ timeout: 20_000 });
  const run = page.url(); const c = await browser.newContext(); const p2 = await c.newPage(); await signIn(p2, "demo-bia");
  for (const u of [run, `${run}/evidencias`, `${run}/exportar.json`, priv, "/r/demo-ana/atlas-interno", `/api/v1/runs/${run.split("/").at(-1)}`]) expect((await p2.request.get(u)).status(), u).toBe(404);
  await c.close(); await page.goto("/conta/repositorios"); await page.getByRole("button", { name: "Retirar acesso" }).click(); expect((await page.request.get(priv)).status()).toBe(404);
});

test("organização, plano Teams e avaliação recorrente", async ({ page }) => {
  await signIn(page, "demo-ana"); await page.getByLabel("Nome da nova organização").fill("Cooperativa Raiz"); await page.getByRole("button", { name: "Criar organização" }).click(); await expect(page.getByRole("heading", { name: "Cooperativa Raiz" })).toBeVisible();
  await page.goto("/planos"); await page.getByRole("button", { name: "Assinar para Cooperativa Raiz" }).click(); await page.getByRole("button", { name: "Simular pagamento aprovado" }).click();
  await page.goto("/org/cooperativa-raiz"); await page.getByLabel("Login no GitHub").fill("demo-bia"); await page.getByRole("button", { name: "Adicionar pessoa" }).click(); await expect(page.getByText(/demo-bia, membro/)).toBeVisible();
  for (const r of ["horta-do-bairro", "medidas-de-campo"]) { await page.goto(`/r/demo-ana/${r}`); await page.getByRole("link", { name: /Fazer a análise completa|Analisar de novo/ }).click(); await page.getByLabel("Pagar e guardar em").selectOption({ label: "Cooperativa Raiz" }); await page.getByRole("button", { name: "Trocar conta" }).click(); await page.getByRole("button", { name: /do saldo/ }).click(); await expect(page.getByRole("heading", { name: "O que melhorar primeiro" })).toBeVisible({ timeout: 20_000 }); }
  await page.goto("/org/cooperativa-raiz"); await page.getByLabel("demo-ana/horta-do-bairro").selectOption("7"); await page.locator("li", { hasText: "demo-ana/horta-do-bairro" }).getByRole("button", { name: "Salvar" }).click(); await expect(page.getByRole("status")).toContainText("Agenda salva"); await expect(page.getByLabel("demo-ana/horta-do-bairro")).toHaveValue("7"); await check(page, "23-organizacao");
});

test("contestação e exclusão de conta", async ({ page, browser }) => {
  await signIn(page, "demo-ana", "/r/demo-ana/medidas-de-campo"); await page.locator("#F1, #A1").first().locator("summary").click(); await page.getByRole("link", { name: "Contestar este resultado" }).first().click(); await check(page, "24-contestar"); await page.getByLabel("O que está errado e onde está a evidência").fill("Os testes de integração ficam em outro repositório público."); await page.getByRole("button", { name: "Enviar contestação" }).click(); await expect(page.getByText("em análise")).toBeVisible();
  const c = await browser.newContext(); const adm = await c.newPage(); await signIn(adm, "demo-caio", "/admin/contestacoes"); await check(adm, "25-admin-contestacoes"); await adm.getByLabel("Decisão e motivo").fill("O critério não reconhece esse arranjo."); await adm.getByRole("button", { name: "Aceitar", exact: true }).click(); await expect(adm.getByText("aceita", { exact: false }).first()).toBeVisible();
  expect((await page.request.get("/admin/contestacoes")).status()).toBe(404); await c.close();
  const b = await browser.newContext(); const bia = await b.newPage(); await signIn(bia, "demo-bia", "/conta/perfil"); await bia.getByLabel(/para confirmar/).fill("demo-bia"); await bia.getByRole("button", { name: "Excluir conta e perfil" }).click(); await expect(bia.getByRole("status")).toContainText("excluídos"); expect((await bia.request.get("/p/demo-bia")).status()).toBe(404); await bia.goto("/buscar?q=demo-bia"); await expect(bia.getByRole("alert")).toContainText("pediu para não aparecer"); await b.close();
});

test("segurança HTTP: origem, redirecionamento, webhook e cabeçalhos", async ({ page, request, baseURL }) => {
  expect((await request.post("/acoes/sair", { headers: { origin: "https://evil.test" }, form: { back: "/" } })).status()).toBe(403);
  expect((await request.post("/acoes/sair", { form: { back: "/" } })).status(), "sem origem").toBe(403);
  const r = await request.post("/acoes/entrar-demo", { headers: { origin: baseURL! }, form: { login: "demo-ana", back: "//evil.test" }, maxRedirects: 0 }); expect(r.status(), await r.text()).toBe(303); expect(r.headers().location).toBe("/"); expect(r.headers()["set-cookie"]).toMatch(/HttpOnly.*SameSite=Lax/i);
  expect((await request.post("/api/webhooks/billing", { headers: { origin: baseURL!, "content-type": "application/json", "x-skyforge-signature": "0".repeat(64) }, data: "{}" })).status()).toBe(401);
  expect((await request.post("/api/webhooks/billing", { headers: { "content-type": "application/json", "x-skyforge-signature": "0".repeat(64) }, data: "{}" })).status(), "provedor não envia Origin").toBe(401);
  expect((await page.goto("/"))!.headers()["content-security-policy"]).toContain("script-src 'self'");
  await page.goto("/?lang=en"); await expect(page.getByRole("heading", { level: 1 })).toContainText("Your code shows more than stars"); await check(page, "26-landing-en", false);
});
