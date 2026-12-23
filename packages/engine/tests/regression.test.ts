// Falsos positivos encontrados em repositórios públicos reais durante a calibração de 2026-12-23.
import assert from "node:assert/strict";
import { test } from "node:test";
import { assess, localFacts, Snapshot } from "../src/index.ts";
import { CASES, crit, methodology, run } from "./helpers.ts";
const base = CASES.smallExcellent!.files;
const key = "AKIA" + "QWERTYUIOPASDFGH";

test("credencial em teste pede conferência, não zera; valor de documentação é ignorado", async () => {
  const a = crit(await run({ ...base, "backend/Tests/Api/StorageTests.cs": `var k = "${key}";\n` }), "C1");
  assert.equal(a.score, 2); assert.ok(!JSON.stringify(a).includes(key));
  assert.ok(crit(await run({ ...base, "src/doc.ts": `// ${"AKIA" + "IOSFODNN7EXAMPLE"}\n` }), "C1").score! >= 3);
});
test("comentário em bloco de código não é título nem prova de adoção", async () => {
  const a = await run({ ...base, "docs/deploy.md": "# Deploy\n\n```sh\n# CORS em produção\n# Usado por: https://exemplo.org\n```\n", "src/Contracts/Users/Saved.ts": "export const a = 1;\n" });
  assert.equal(crit(a, "H1").status, "insufficient_evidence");
});
test("arquivo gerado e cópia idêntica não contam como código do projeto", async () => {
  const big = `const x = new Function("a");\n${"let y = 1;\n".repeat(3000)}`;
  const a = await run({ ...base, "ds/_ds_bundle.js": big, "web/support.js": `// Auto-generated. Do not edit\n${big}` });
  assert.equal(crit(a, "C4").score, 4); assert.equal(crit(a, "A4").score, 4);
  const one = await run({ ...base, "a/x.ts": big }), two = await run({ ...base, "a/x.ts": big, "b/x.ts": big });
  assert.equal(one.classification.sourceFiles, two.classification.sourceFiles);
});
test("endereço de loopback como padrão não é ambiente fixo no código", async () => {
  const f = { ...CASES.sociallyRelevantNoAdoption!.files, "src/api/x.ts": 'export const API = process.env.API ?? "http://127.0.0.1:87";\n' };
  assert.ok(!crit(await run(f), "B5").rationale.pt.includes("endereço fixo"));
  assert.ok(crit(await run({ ...f, "src/api/y.ts": 'export const H = "http://10.1.2.3/api";\n' }), "B5").rationale.pt.includes("endereço fixo"));
});
test("conteúdo sem código não é cobrado por instalação nem configuração", async () => {
  const a = await run({ "README.md": "# Dossiê\n\nDossiê cidadão que reúne documentos para proteger nascentes de uma cidade.\n", "index.html": '<html lang="pt-BR"><img src="a" alt="b"></html>' });
  for (const id of ["B5", "F4", "A1"]) assert.equal(crit(a, id).status, "not_applicable", id);
});
test("dependências são medidas em relação ao tamanho do projeto", async () => {
  const deps = JSON.stringify({ dependencies: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`d${i}`, "1.0.0"])) });
  const files = (n: number) => ({ "package.json": deps, ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`src/f${i}.ts`, `export const v${i} = ${i};\n`])) });
  assert.ok(crit(await run(files(1000)), "G1").score! > crit(await run(files(20)), "G1").score!);
});
test("Next.js sem rotas de API é aplicação, não serviço", async () => {
  const f = { "package.json": JSON.stringify({ dependencies: { next: "16.0.0", react: "19.0.0" } }), "app/page.tsx": "export default () => <main/>;\n" };
  assert.equal((await run(f)).classification.kind, "application");
  assert.equal((await run({ ...f, "app/api/x/route.ts": "export const GET = () => 1;\n" })).classification.kind, "service");
});
test("plugin de editor versionado não é código do projeto", async () => {
  const a = await run({ "src/a.ts": "export const a = 1;\n", ".obsidian/plugins/x/main.js": "module.exports = {};\n".repeat(500) });
  assert.equal(a.classification.sourceFiles, 1);
});
test("README que existe mas não foi lido não vira README ausente", async () => {
  const files = Object.entries(CASES.smallExcellent!.files).map(([path, text]) => ({ path, size: text.length, text: path === "README.md" ? null : text }));
  const a = await assess(new Snapshot(localFacts("ana/p"), "c".repeat(40), files, false, true), { methodology, depth: "index" });
  for (const id of ["D1", "E1", "E2"]) assert.equal(crit(a, id).status, "insufficient_evidence", id);
});
