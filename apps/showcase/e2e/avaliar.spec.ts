import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { CASES } from "../../../packages/engine/tests/helpers.ts";

// Repositórios fictícios do conjunto de calibração, servidos no lugar do GitHub.
const REPOS: Record<string, Record<string, string>> = { vazao: CASES.smallExcellent!.files, rascunho: { "README.md": "# Rascunho\n", "index.js": "console.log('oi')\n" }, quebrado: {} };
const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "x-ratelimit-reset" };
async function github(ctx: BrowserContext, name = "Ana <img src=x onerror=alert(1)>") {
  await ctx.route("https://api.github.com/**", (r) => {
    const p = new URL(r.request().url()).pathname, s = p.split("/"), json = (b: unknown) => r.fulfill({ json: b, headers: cors });
    if (s[1] === "users" && s[2] === "ninguem") return r.fulfill({ status: 404, json: {}, headers: cors });
    if (s[1] === "users" && s[2] === "limite") return r.fulfill({ status: 403, json: {}, headers: { ...cors, "x-ratelimit-reset": String(Math.ceil(Date.now() / 1000) + 600) } });
    if (s[1] === "users" && s.length === 3) return json({ login: s[2], name: s[2] === "ana" ? name : "Beto", type: "User", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4", public_repos: 3 });
    if (s[1] === "users") return json((s[2] === "ana" ? ["vazao", "rascunho", "quebrado"] : ["rascunho", "vazao"]).map((n) => ({ name: n, full_name: `${s[2]}/${n}`, html_url: `https://github.com/${s[2]}/${n}`, description: null, fork: false, archived: false, default_branch: "main", size: 9, language: null, stargazers_count: 0, license: null, topics: [], created_at: "2026-01-01T00:00:00Z", pushed_at: "2026-12-01T00:00:00Z" })));
    if (s[4] === "contributors") return json([{ login: "cursoragent", contributions: 90, type: "User" }, { login: s[2], contributions: 9, type: "User" }]);
    if (s[3] === "quebrado") return r.fulfill({ status: 409, json: {}, headers: cors });
    if (s[4] === "branches") return json({ commit: { sha: "a".repeat(40) } });
    return json({ truncated: false, tree: Object.entries(REPOS[s[3]!]!).map(([path, t]) => ({ path, mode: "100644", type: "blob", size: Buffer.byteLength(t) })) });
  });
  await ctx.route("https://raw.githubusercontent.com/**", (r) => { const [, , n, , ...p] = new URL(r.request().url()).pathname.split("/"); return r.fulfill({ body: REPOS[n!]![decodeURIComponent(p.join("/"))]!, headers: cors }); });
  await ctx.route("https://avatars.githubusercontent.com/**", (r) => r.fulfill({ status: 404 }));
}
const wide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const axe = async (p: Page) => { await p.waitForTimeout(1600); const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze(); expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]); };

test("da capa à carta: busca, leitura, evidência e imagem", async ({ page, context }) => {
  await github(context);
  const foreign: string[] = []; page.on("request", (r) => { const h = new URL(r.url()).hostname; if (!/^(localhost|api\.github\.com|raw\.githubusercontent\.com|avatars\.githubusercontent\.com|)$/.test(h)) foreign.push(h); });
  let alerts = 0; page.on("dialog", (d) => { alerts++; void d.dismiss(); });
  await page.goto("/sky-forge/");
  await page.getByLabel("Usuário do GitHub").fill("https://github.com/ana"); await page.getByRole("button", { name: "Ver carta" }).click();
  await expect(page.locator("#r-name")).toContainText("Ana", { timeout: 20_000 });
  await expect(page.locator("#r-projects > details")).toHaveCount(2);
  await expect(page.locator("#r-projects")).toContainText("Autoria");   // o agente de IA não vira coautor
  await expect(page.locator("#r-strong li").first()).toBeVisible(); await expect(page.locator("#r-sky details")).toHaveCount(2); await expect(page.locator("#r-themes")).not.toBeEmpty();
  await page.locator("#r-projects .crits details").first().locator("summary").click();
  await expect(page.locator("#r-projects .evid a").first()).toHaveAttribute("href", /^https:\/\/github\.com\/ana\//);
  await page.getByRole("button", { name: "Ver o verso" }).click(); await expect(page.locator(".sky-back")).toContainText("Não é uma nota da pessoa");
  await page.getByRole("button", { name: "Ver a frente" }).click();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar imagem" }).click()]); expect(d.suggestedFilename()).toBe("skyforge-ana.png");
  await expect(page.locator("#rm-view svg")).toHaveCount(1); await page.getByRole("checkbox", { name: "Selo" }).check(); await page.getByRole("radio", { name: "English" }).check(); await expect(page.locator("#rm-view")).toContainText("What my projects show");
  const add = new URL((await page.locator("#rm-add").getAttribute("href"))!); expect(add.pathname).toBe("/ana/ana/new/main"); expect(add.searchParams.get("value")).toContain("show: strip,text,seal"); await expect(page.locator("#rm-make")).toContainText("ana/ana");
  expect(alerts).toBe(0); expect(foreign).toEqual([]); expect(await wide(page)).toBeLessThanOrEqual(0); await axe(page);
});
test("dois perfis: o que somam, com exemplos", async ({ page, context }) => {
  await github(context, "Ana"); await page.goto("/sky-forge/avaliar/?u=ana&com=beto");
  await expect(page.locator("#j-title")).toHaveText("O que Ana e Beto somam", { timeout: 20_000 });
  await expect(page.locator("#j-offers section")).toHaveCount(2); await expect(page.locator("#j-sky svg").first()).toHaveAttribute("aria-label", /Engenharia: /); expect(await wide(page)).toBeLessThanOrEqual(0); await axe(page);
  await page.goto("/sky-forge/avaliar/?u=ana&com=ANA"); await expect(page.locator("#p-text")).toContainText("são o mesmo");
});
for (const [u, m] of [["ninguem", "não encontrou"], ["limite", /em (9|10|11) min/], ["nome inválido!", "não parece"]] as const) test(`erro com saída: ${u}`, async ({ page, context }) => {
  await github(context); await page.goto(`/sky-forge/avaliar/?u=${encodeURIComponent(u)}`); await expect(page.locator("#p-text")).toContainText(m); await axe(page);
});
test("voltar durante a leitura encerra a leitura antiga", async ({ page, context }) => {
  await github(context, "Ana"); await page.goto("/sky-forge/avaliar/");
  await page.route("https://raw.githubusercontent.com/**", async (r) => { await new Promise((k) => setTimeout(k, 250)); await r.fallback(); });
  await page.locator("#q-idle").fill("ana"); await page.keyboard.press("Enter"); await expect(page.locator("#scan")).toBeVisible(); await page.goBack(); await expect(page.locator("#idle")).toBeVisible();
  await page.waitForTimeout(4000); await expect(page.locator("#idle")).toBeVisible(); await expect(page.locator("#result")).toBeHidden();
});
test("falha parcial avisa e não fica guardada como completa", async ({ page, context }) => {
  await github(context, "Ana"); let down = true;
  await context.route("https://api.github.com/repos/ana/rascunho/contributors**", (r) => (down ? r.fulfill({ status: 502, json: {}, headers: cors }) : r.fallback()));
  await page.goto("/sky-forge/avaliar/?u=ana"); await expect(page.locator("#r-notes")).toContainText("Não foi possível ler rascunho", { timeout: 20_000 });
  down = false; await page.reload(); await expect(page.locator("#r-projects > details")).toHaveCount(2, { timeout: 20_000 });
});
test("páginas de entrada: temas, movimento reduzido e largura", async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/avaliar/", "/avaliar/metodo/", "/produto/", "/galeria/", "/design-system/", "/evolucao/", "/metodo/", "/sobre/", "/projects/iautos/", "/projects/iautos/artefatos/", "/projects/iautos/lacunas/", "/projects/iautos/agentes/"]) for (const theme of ["dark", "light"]) {
    await page.goto(`/sky-forge${path}`); await page.evaluate((t) => localStorage.setItem("sf-mk-theme", t), theme); await page.reload();
    expect(await wide(page), path).toBeLessThanOrEqual(0);
    await expect(page.locator("main#main-content"), path).toHaveCount(1); await expect(page.locator("h1:visible"), path).toHaveCount(1);
    if (!["/design-system/", "/evolucao/"].includes(path)) await axe(page);
  }
  await page.goto("/sky-forge/avaliar/"); await page.getByRole("radio", { name: "Arquiteto" }).check(); await expect(page.locator("#demo-card")).toContainText("nível 58");
});
test("planejar, propósito e projetos: um caminho sem beco", async ({ page, context }) => {
  await page.goto("/sky-forge/"); await page.getByRole("main").getByRole("link", { name: "Planejar uma ideia" }).click();
  await expect(page.locator("#etapas .trail > li")).toHaveCount(7);
  await page.getByRole("link", { name: "Começar no meu computador" }).click(); await expect(page.locator("#comecar")).toBeInViewport();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]); await page.getByRole("button", { name: /Copiar: git clone/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("git clone https://github.com/sraphaz/sky-forge.git");
  await page.getByRole("link", { name: "Entender a nota de propósito" }).click(); await expect(page.locator("#lentes details")).toHaveCount(5); await expect(page.locator("#exemplo .orbit svg")).toHaveAttribute("aria-label", /Bem-estar coletivo 60 a 79/);
  await page.getByRole("link", { name: "Ver o plano do IAutos" }).click(); await expect(page.locator("h1")).toHaveText("IAutos"); await expect(page.locator("main")).not.toContainText("sky.ps1");
  await page.getByRole("navigation", { name: /Páginas do projeto/ }).getByRole("link", { name: "Arquivos" }).click();
  await page.getByRole("button", { name: "Abrir Visão da ideia" }).focus(); await page.keyboard.press("Enter"); await expect(page.getByRole("dialog")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.getByRole("button", { name: "Abrir Visão da ideia" })).toBeFocused();
});
for (const old of ["hub", "agentes"]) test(`endereço antigo leva a Projetos: ${old}`, async ({ page }) => { await page.goto(`/sky-forge/${old}/`); await expect(page).toHaveURL(/\/galeria\/$/); });
test("todo link interno existe, e nada expõe o computador de quem publicou", async ({ page, request }) => {
  test.setTimeout(120_000); const seen = new Set<string>(), todo = ["/sky-forge/"];
  while (todo.length) { const u = todo.pop()!; if (seen.has(u)) continue; seen.add(u); const r = await request.get(u); expect(r.status(), u).toBe(200); const html = await r.text(); expect(html, u).not.toMatch(/C:\\+Users|iautos-package\.zip/);
    for (const [, h] of html.matchAll(/<a[^>]+href="(\/sky-forge\/[^"#?]*)/g)) todo.push(h!); }
  expect(seen.size).toBeGreaterThan(12); await page.goto("/sky-forge/produto/"); for (const id of await page.locator('main a[href^="#"]').evaluateAll((a) => a.map((x) => x.getAttribute("href")!))) await expect(page.locator(id)).toHaveCount(1);
});
test("fundo: enfeite que não atrapalha, e parado para quem pede menos movimento", async ({ page }) => {
  const shot = () => page.locator("canvas.cosmos").evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.goto("/sky-forge/produto/"); await expect(page.locator("canvas.cosmos")).toHaveAttribute("aria-hidden", "true"); await expect(page.locator("canvas.cosmos")).toHaveCSS("pointer-events", "none");
  const a = await shot(); await page.waitForTimeout(700); expect(await shot()).not.toBe(a);
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.reload(); await page.waitForTimeout(400); const b = await shot(); await page.waitForTimeout(700); expect(await shot()).toBe(b);
});
