import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPublicGitHubFacts, semanticReadFailed } from "../src/manual-report.ts";
import { methodology } from "./helpers.ts";

test("relatório manual traz metadados e histórico público do GitHub", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = String(input).replace("https://api.github.com", "");
    if (path === "/repos/ana/projeto") return Response.json({ description: "Ferramenta útil", fork: true, archived: false, stargazers_count: 42, license: { spdx_id: "MIT" }, topics: ["cli", "audit"], homepage: "https://example.com", created_at: "2026-01-01T00:00:00Z", pushed_at: "2026-12-01T00:00:00Z" });
    if (path === "/repos/ana/projeto/contributors?per_page=100") return Response.json([{ login: "ana", contributions: 10, type: "User" }, { login: "build[bot]", contributions: 2, type: "Bot" }]);
    if (path === "/repos/ana/projeto/releases?per_page=20") return Response.json([{ tag_name: "v1.2.0", published_at: "2026-11-01T00:00:00Z", html_url: "https://github.com/ana/projeto/releases/tag/v1.2.0" }]);
    if (path === "/repos/ana/projeto/issues?state=all&per_page=100") return Response.json([
      { state: "open", author_association: "OWNER", user: { login: "ana", type: "User" } },
      { state: "closed", author_association: "NONE", user: { login: "bia", type: "User" } },
      { state: "closed", author_association: "CONTRIBUTOR", user: { login: "caio", type: "User" }, pull_request: { merged_at: "2026-11-02T00:00:00Z" } },
      { state: "open", author_association: "NONE", user: { login: "dora", type: "User" }, pull_request: { merged_at: null } },
    ]);
    throw new Error(`URL inesperada: ${path}`);
  }) as typeof fetch;
  try {
    const facts = await loadPublicGitHubFacts("ana/projeto");
    assert.equal(facts.description, "Ferramenta útil");
    assert.equal(facts.isFork, true);
    assert.equal(facts.licenseSpdx, "MIT");
    assert.deepEqual(facts.topics, ["cli", "audit"]);
    assert.equal(facts.history?.contributors?.[1]?.bot, true);
    assert.equal(facts.history?.releases?.[0]?.tag, "v1.2.0");
    assert.deepEqual(facts.history?.issues, { open: 1, closed: 1, externalAuthors: ["bia"], url: "https://github.com/ana/projeto/issues?q=is%3Aissue" });
    assert.deepEqual(facts.history?.pulls, { open: 1, merged: 1, closedUnmerged: 0, externalAuthors: ["caio", "dora"], url: "https://github.com/ana/projeto/pulls" });
  } finally {
    globalThis.fetch = real;
  }
});

test("falha total de IA continua detectada quando parte dos critérios semânticos não se aplica", () => {
  const semantic = methodology.criteria.filter((c) => c.method === "semantic").map((c) => c.id);
  assert.ok(semantic.length >= 2);
  assert.equal(semanticReadFailed([
    { criterionId: semantic[0]!, status: "insufficient_evidence" },
    { criterionId: semantic[1]!, status: "not_applicable" },
  ] as any, methodology), true);
  assert.equal(semanticReadFailed([
    { criterionId: semantic[0]!, status: "scored" },
    { criterionId: semantic[1]!, status: "not_applicable" },
  ] as any, methodology), false);
});
