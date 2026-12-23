import assert from "node:assert/strict";
import { test } from "node:test";
import { loadCommercial, loadMethodology, plan, reportHtml, assess, Snapshot, localFacts } from "../src/index.ts";
import { ROOT } from "./helpers.ts";

test("relatório: arquivo único, sem script, com texto do repositório neutralizado e aviso quando falta a IA", async () => {
  const m = loadMethodology(ROOT), text = 'Ajuda <script>alert(1)</script> moradores a cuidar de hortas urbanas "juntos".\n';
  const files = Object.entries({ "README.md": `# Horta\n\n${text}`, "src/<img src=x>.js": "try { a() } catch (e) {}\n" }).map(([path, t]) => ({ path, text: t, size: t.length }));
  const a = await assess(new Snapshot(localFacts("ana/<b>x</b>"), "a".repeat(40), files), { methodology: m, depth: "deep" });
  const html = reportHtml(a, m, "pt");
  assert.doesNotMatch(html, /<script|<img|<b>|https?:\/\//); assert.match(html, /sem a leitura do código por IA/); assert.match(html, /noindex/);
  assert.match(reportHtml({ ...a, usage: { ...a.usage, calls: 3 } }, m, "en"), /What to improve first/);
  assert.doesNotMatch(plan(a, m, "pt", false), /<b>/);
});
test("oferta atual: um preço para qualquer tamanho e mensal com três análises", () => {
  const c = loadCommercial(ROOT), p = c.plans.find((x) => x.id === "builder")!;
  assert.deepEqual([...new Set(c.size_classes.map((s) => `${s.one_off_cents}/${s.credits}`))], ["2000/1"]); assert.deepEqual([p.price_cents, p.credits], [3000, 3]);
});
