import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { assess, localFacts, Snapshot } from "../src/index.ts";
import { CHALLENGE_NAMES, readPurpose } from "../src/humanity.ts";
import { methodology, ROOT } from "./helpers.ts";
const read = async (readme: string) => { const s = new Snapshot(localFacts("ana/p"), "c".repeat(40), [{ path: "README.md", size: readme.length, text: readme }, { path: "src/a.ts", size: 20, text: "export const a = 1;\n" }], false); return readPurpose(s, await assess(s, { methodology, depth: "index" })); };
test("os nomes acompanham o catálogo de desafios", () => {
  const c = parse(readFileSync(join(ROOT, "docs/humanity/challenges-catalog.yaml"), "utf8")) as { challenges: { id: string }[] };
  assert.deepEqual(Object.keys(CHALLENGE_NAMES).sort(), c.challenges.map((x) => x.id).sort());
});
test("sugere conexão pelo que o projeto declara e mostra o termo", async () => {
  const p = await read("# Rio Vivo\n\nMapa cidadão para proteger nascentes e recuperar os rios da Mata Atlântica com moradores.\n");
  assert.equal(p.connections[0]!.id, "CH-BIODIVERSITY"); assert.ok(p.connections[0]!.terms.includes("nascentes")); assert.match(p.statement!, /proteger nascentes/);
});
test("vocabulário comum de software não vira causa humanitária", async () => {
  const p = await read("# Deploy kit\n\nFerramenta de linha de comando para criar ambientes, checar a saúde do serviço e publicar em produção com uma comunidade ativa.\n\n## Uso\n\nHealth check, cluster environment, open source.\n");
  assert.deepEqual(p.connections, []);
});
test("tema mede profundidade: só no README, na documentação ou no código", async () => {
  const readme = "# Cantos\n\nBiblioteca de mantras e cantos sagrados para contemplação diária das pessoas.\n", doc = "Guia de mantras para meditação e contemplação.\n";
  const make = async (extra: Record<string, string>) => { const f = Object.entries({ "README.md": readme, "src/a.ts": "export const a = 1;\n", ...extra }).map(([path, text]) => ({ path, size: text.length, text })); const s = new Snapshot(localFacts("ana/cantos"), "c".repeat(40), f, false); return readPurpose(s, await assess(s, { methodology, depth: "index" })).themes[0]!; };
  assert.deepEqual([(await make({})).id, (await make({})).depth], ["spirituality", 1]);
  assert.equal((await make({ "docs/a.md": doc, "docs/b.md": doc })).depth, 2);
  assert.equal((await make({ "src/mantraList.ts": "export const mantraList = [];\n", "src/mantraPlayer.ts": "export const x = 1;\n", "src/chantSync.ts": "export const y = 2;\n" })).depth, 3);
});
test("tema de som reconhece som em português sem confundir son em inglês", async () => {
  const p = await read("# Mapa do Som\n\nArquivo vivo do som das ruas e das gravações do bairro.\n");
  assert.equal(p.themes[0]!.id, "sound");
  const q = await read("# Son notebook\n\nA guide for every son in the family to write together.\n");
  assert.ok(!q.themes.some((t) => t.id === "sound"));
});
test("esquema Sky: faixa provável sem confirmação não passa de 40–59, e sem sinal não vira zero", async () => {
  const p = await read("# Kit\n\nFerramenta para renomear arquivos em lote no terminal com rapidez.\n");
  assert.ok(p.sky.every((l) => l.band === null)); assert.deepEqual(p.sky.map((l) => l.id), ["SPI", "HCE", "GAP", "CWB", "UXD"]);
  const q = await read("# Rio Vivo\n\nMapa comunitário e gratuito para moradores protegerem nascentes e aprenderem sobre os rios.\n");
  assert.ok(q.sky.filter((l) => l.band).length >= 3); assert.ok(q.sky.every((l) => l.band === null || ["20–39", "40–59"].includes(l.band)));
  assert.ok(q.sky.find((l) => l.id === "GAP")!.terms.includes("nascentes"));
});
