import assert from "node:assert/strict";
import { test } from "node:test";
import { FINISH, renderCard, type TierId } from "../../ui/src/card.ts";
const base = { login: "ana", name: "Ana", tier: { id: "builder" as TierId, name: "Construtor" }, level: 12, preview: true, projects: 2, evidence: 40, method: "SAF 1.0.0", stars: [{ id: "a", label: "Engenharia", score: 70, projects: 1 }, { id: "b", label: "Arquitetura", score: null, projects: 0 }, { id: "c", label: "Segurança", score: 0, projects: 1 }] };
test("carta escapa qualquer texto externo", () => {
  const s = renderCard({ ...base, name: `"><script>alert(1)</script>`, login: "x' onload='y", avatar: `https://a/"onerror="z` });
  assert.ok(!/<script|onload='|"onerror="/.test(s));
});
test("carta é estável, distingue falta de evidência de zero e tem texto alternativo", () => {
  assert.equal(renderCard(base), renderCard(base));
  const s = renderCard(base);
  assert.equal(s.match(/data-star/g)!.length, 3); assert.equal(s.match(/stroke-dasharray/g)!.length, 1);
  assert.match(s, /aria-label="Ana\. Construtor, nível 12\. Engenharia 70, Segurança 0"/);
  for (const id of Object.keys(FINISH) as TierId[]) assert.ok(renderCard({ ...base, tier: { id, name: id } }).startsWith("<svg"));
});
