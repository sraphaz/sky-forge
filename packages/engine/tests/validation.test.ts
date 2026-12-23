import assert from "node:assert/strict";
import { test } from "node:test";
import type { Assessment } from "../src/types.ts";
import { summarize, type Run } from "../src/validation.ts";
import { ROOT } from "./helpers.ts";
import { loadMethodology } from "../src/methodology.ts";

const m = loadMethodology(ROOT), ai = m.criteria.filter((c) => c.method !== "deterministic").map((c) => c.id);
const run = (scores: (id: string) => number | null, usd = 0.3): Run => ({ project: "p", usd, seconds: 40, assessment: { criteria: m.criteria.map((c) => { const s = scores(c.id); return { criterionId: c.id, score: s, status: s === null ? "insufficient_evidence" : "scored" }; }) } as unknown as Assessment });

test("prova da IA: aprova leituras estáveis e reprova variação, falta de nota e leitura única", () => {
  assert.equal(summarize([run(() => 3), run(() => 3), run(() => 2)], m, 5.5, "x").ok, true, "um ponto de diferença é tolerado");
  const wild = summarize([run(() => 1), run((id) => (id === ai[0] ? 1 : 4))], m, 5.5, "x"); assert.equal(wild.ok, false); assert.match(wild.markdown, /Notas que variaram/);
  assert.equal(summarize([run(() => null), run(() => null)], m, 5.5, "x").ok, false);
  const half = summarize([run(() => 3), run((id) => (id === ai[0] ? null : 3))], m, 5.5, "x"); assert.ok(half.stable < 1, "nota em uma leitura e falta na outra conta como instável");
  assert.equal(summarize([run(() => 3)], m, 5.5, "x").ok, false, "uma leitura não prova estabilidade");
});
