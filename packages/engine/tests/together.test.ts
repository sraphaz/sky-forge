import assert from "node:assert/strict";
import { test } from "node:test";
import { together, type Side } from "../src/together.ts";
import type { Assessment } from "../src/types.ts";
const T = { pt: "Faça", en: "Do" };
const project = (name: string, scores: Record<string, number>, lang = "TypeScript", role = "author") => {
  const recommendations = Object.entries(scores).filter(([, s]) => s < 3).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([criterionId], i) => ({ criterionId, priority: i + 1, text: T }));
  return { name, role, assessment: { criteria: Object.entries(scores).map(([criterionId, score]) => ({ criterionId, score, status: "scored", evidence: [{ url: `https://github.com/x/${name}`, path: "a.md" }] })), recommendations, classification: { languages: [{ name: lang, bytes: 100 }] } } as unknown as Assessment };
};
const side = (competences: Side["competences"], ...projects: Side["projects"]): Side => ({ competences, projects });
test("oferta exige prova de quem leva e falta real de quem recebe", () => {
  const a = side([{ id: "x", score: 90 }, { id: "y", score: 50 }], project("p", { A1: 4, B3: 1, C1: 3, D1: 1 })), b = side([{ id: "x", score: 60 }, { id: "y", score: 55 }], project("q", { A1: 1, B3: 4, C1: 4, D1: 2 }, "Go"));
  const t = together(a, b, ["x", "y", "z"]);
  assert.deepEqual(t.offers.map((o) => o.map((x) => [x.criterionId, x.source.project, x.need.project])), [[["A1", "p", "q"]], [["B3", "q", "p"]]]);
  assert.deepEqual(t.shared, ["C1"]); assert.deepEqual(t.open.map((o) => o.criterionId), ["D1"]);
  assert.deepEqual(t.sky.map((s) => s.holder), [0, "both", null]);
  assert.deepEqual(t.languages, { shared: [], only: [["TypeScript"], ["Go"]] });
});
test("quem já demonstrou em outro projeto não recebe a oferta, e trabalho de equipe não conta", () => {
  const a = side([], project("p", { A1: 4 }));
  assert.equal(together(a, side([], project("q", { A1: 0 }), project("r", { A1: 3 })), []).offers[0].length, 0);
  assert.equal(together(side([], project("p", { A1: 4 }, "Go", "collaborator")), side([], project("q", { A1: 0 })), []).offers[0].length, 0);
});
test("a ordem dos perfis não muda o conteúdo", () => {
  const a = side([{ id: "x", score: 90 }], project("p", { A1: 4, B3: 1 })), b = side([{ id: "x", score: 40 }], project("q", { A1: 1, B3: 4 })), i = together(a, b, ["x"]), j = together(b, a, ["x"]);
  assert.deepEqual(i.offers[0].map((o) => o.criterionId), j.offers[1].map((o) => o.criterionId)); assert.equal(i.sky[0]!.holder, 0); assert.equal(j.sky[0]!.holder, 1);
});
test("ofertas e lacunas abertas mostram primeiro a recomendação mais urgente", () => {
  const a = side([], project("p", { A1: 4, B1: 4, C1: 0, D1: 2 })), b = side([], project("q", { A1: 2, B1: 0, C1: 2, D1: 0 }));
  const t = together(a, b, []);
  assert.deepEqual(t.offers[0].map((o) => o.criterionId), ["B1", "A1"]);
  assert.deepEqual(t.open.map((o) => o.criterionId), ["D1", "C1"]);
});
test("quando o mesmo critério aparece em vários projetos, fica a recomendação mais urgente", () => {
  const strong = side([], project("p", { A1: 4 }));
  const need = side([], project("q", { A1: 2, B1: 0 }), project("r", { A1: 0, B1: 4 }));
  const t = together(strong, need, []);
  assert.equal(t.offers[0][0]!.criterionId, "A1");
  assert.equal(t.offers[0][0]!.need.project, "r");
});
