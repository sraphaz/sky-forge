import { expect, test } from "@playwright/test";
test("telas principais cabem no celular", async ({ page }) => {
  for (const [n, u] of [["landing", "/"], ["perfil", "/p/demo-ana"], ["projeto", "/r/demo-ana/horta-do-bairro"], ["ranking", "/rankings/engineering"], ["planos", "/planos"], ["metodologia", "/metodologia"], ["evolucao", "/p/demo-ana/evolucao"], ["historico", "/r/demo-ana/horta-do-bairro/historico"]] as const) {
    expect((await page.goto(u))!.status(), u).toBe(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), u).toBeLessThanOrEqual(0);
    if (process.env.SKY_SHOTS) await page.screenshot({ path: `${process.env.SKY_SHOTS}/celular-${n}.png`, fullPage: true });
  }
});
