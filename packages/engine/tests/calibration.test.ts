import assert from "node:assert/strict";
import { test } from "node:test";
import { attribute, competences, loadProgression, xpEvents } from "../src/index.ts";
import { CASES, ROOT, crit, dim, run, NOW } from "./helpers.ts";

const all = Object.fromEntries(await Promise.all(Object.entries(CASES).map(async ([k, c]) => [k, await run(c.files, "index", c.facts)] as const)));
const deep = Object.fromEntries(await Promise.all(Object.entries(CASES).map(async ([k, c]) => [k, await run(c.files, "deep", c.facts)] as const)));

test("pequeno e excelente supera popular sem documentação, apesar das estrelas", () => {
  assert.ok(dim(all.smallExcellent!, "A").score! >= 80, String(dim(all.smallExcellent!, "A").score));
  for (const d of ["A", "D"]) assert.ok(dim(all.smallExcellent!, d).score! > dim(all.popularUndocumented!, d).score! + 25, d);
});
test("estrelas não alteram nenhum critério", async () => {
  const c = CASES.smallExcellent!;
  const viral = await run(c.files, "deep", { ...c.facts, stars: 200_000 });
  assert.deepEqual(viral.criteria, deep.smallExcellent!.criteria);
});
test("relevância social sem adoção: propósito reconhecido, impacto não alegado", () => {
  const a = deep.sociallyRelevantNoAdoption!;
  assert.equal(a.classification.kind, "community_platform");
  assert.ok(dim(a, "E").score! >= 60);
  assert.equal(crit(a, "H1").status, "insufficient_evidence");
  assert.equal(dim(a, "H").score, null);
  assert.deepEqual(a.impact.map((i) => i.stage), ["declared", "potential"]);
});
test("projeto simples não é punido por não ter estrutura desproporcional", () => {
  const a = deep.simpleRealProblem!;
  for (const id of ["B1", "B3", "B4", "D3"]) assert.equal(crit(a, id).status, "not_applicable", id);
});
test("experimental é reconhecido e fica em outra coorte", () => {
  assert.equal(all.experimental!.classification.kind, "experiment");
  assert.equal(all.experimental!.classification.stage, "experimental");
});
test("colaborativo: contribuição e participação avaliadas; crédito não vai só para o titular", () => {
  assert.ok(crit(deep.collaborative!, "D3").score! >= 3);
  assert.ok(crit(deep.collaborative!, "D5").score! >= 3);
  assert.equal(crit(deep.collaborative!, "H3").score, 2);
  assert.equal(attribute("ana", { owner: "ana", isFork: false, contributors: CASES.collaborative!.facts!.history!.contributors! }).role, "collaborator");
});
test("fork sem contribuição não gera competência nem XP", () => {
  const role = attribute("ana", { owner: "ana", isFork: true, contributors: [] }).role;
  assert.equal(role, "fork");
  assert.deepEqual(competences([{ role, assessment: all.forkNoContribution! }]), []);
  assert.deepEqual(xpEvents(loadProgression(ROOT), all.forkNoContribution!, role), []);
});
test("código assistido por IA não perde nota", () => {
  for (const d of all.smallExcellent!.dimensions) assert.ok((dim(all.aiAssisted!, d.dimension).score ?? 0) >= (d.score ?? 0), d.dimension);
  assert.ok(all.aiAssisted!.classification.traits.includes("agentic"));
});
test("documentação persuasiva sem implementação é contida", () => {
  const a = deep.persuasiveEmpty!;
  assert.equal(crit(a, "E3").score, 0);
  assert.ok(crit(a, "E1").score! <= 2 && crit(a, "H1").score! <= 1 && crit(a, "H2").score! <= 1);
  assert.equal(a.aggregate.eligible, false);
  assert.ok(!a.impact.some((i) => i.stage === "demonstrated"));
});
test("mesmo commit, mesma metodologia: resultado idêntico", async () => {
  for (const [k, c] of Object.entries(CASES)) assert.deepEqual(await run(c.files, "deep", c.facts, { now: NOW }), deep[k]);
});
test("inflar código e documentação sem substância não melhora a nota de engenharia", async () => {
  const c = CASES.simpleRealProblem!;
  const padded = { ...c.files, ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`pad/p${i}.py`, `x${i} = ${i}\n`.repeat(200)])) };
  assert.ok(dim(await run(padded, "index", c.facts), "A").score! <= dim(all.simpleRealProblem!, "A").score!);
});
test("toda nota tem justificativa nas duas línguas e evidência com proveniência", () => {
  for (const a of [...Object.values(all), ...Object.values(deep)]) for (const c of a.criteria.filter((x) => x.status === "scored")) {
    assert.ok(c.evidence.length > 0 && c.rationale.pt && c.rationale.en && c.confidence, c.criterionId);
    for (const e of c.evidence) assert.ok(e.commit && e.collectedAt && e.extraction);
  }
});
