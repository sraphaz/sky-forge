import assert from "node:assert/strict";
import { test } from "node:test";
import type { CardData } from "../../ui/src/card.ts";
import { PIECES, placeBlock, readmeBlock, renderSeal, renderStrip, workflowFile } from "../../ui/src/readme.ts";
const d: CardData = { login: "ana", name: "Ana", tier: { id: "builder", name: "Construtor" }, level: 12, preview: false, projects: 1, evidence: 40, method: "SAF", stars: [{ id: "a", label: "Engenharia", score: 70, projects: 1 }, { id: "b", label: "Arquitetura", score: null, projects: 0 }] };
const block = (over: Partial<CardData> = {}, project = "p", url = "https://github.com/ana/p/blob/x/a.md") => readmeBlock({ ...d, ...over }, [{ skill: "Engenharia", score: 70, items: [{ name: "Testes automatizados", project, url }] }], PIECES, "skyforge");
test("a seção entra no fim, é trocada no lugar e não mexe no resto", () => {
  const mine = "# Oi, sou Ana\n\nMeu texto.\n", once = placeBlock(mine, block());
  assert.ok(once.startsWith("# Oi, sou Ana\n\nMeu texto.\n\n<!-- skyforge:start -->"));
  assert.equal(placeBlock(once, block()), once, "sem mudança, sem commit");
  const moved = `antes\n${block()}\ndepois\n`, next = placeBlock(moved, block({ level: 13 }));
  assert.ok(next.startsWith("antes\n") && next.endsWith("\ndepois\n") && next.includes("nível 13") && !next.includes("nível 12"));
  assert.throws(() => placeBlock("<!-- skyforge:start --> sem fim", block()));
});
test("nomes hostis não viram marcação nem saem da seção", () => {
  const b = block({ name: `x"><script>a</script><!-- skyforge:end -->` }, "p](https://mau.example) <b>", "javascript:alert(1)");
  assert.ok(!/<script|<b>|javascript:|mau\.example\)[^\\]*\]\(/.test(b)); assert.equal(b.split("<!-- skyforge:end -->").length, 2); assert.ok(b.includes("\\]\\(https://mau.example\\)"));
  assert.ok(!/<script/.test(renderStrip({ ...d, name: "<script>" }) + renderSeal({ ...d, tier: { id: "builder", name: "<script>" } })));
});
test("link do README acompanha o arquivo, e não um commit", () => { assert.ok(block({}, "p", `https://github.com/ana/p/blob/${"a".repeat(40)}/a.md#L3`).includes("(https://github.com/ana/p/blob/HEAD/a.md)")); });
test("arquivo de automação pede só o necessário", () => {
  const w = workflowFile(["strip", "text"], "en");
  assert.match(w, /permissions:\n  contents: write\n/); assert.match(w, /show: strip,text\n\s+language: en/); assert.ok(!/secrets\./.test(w));
});
