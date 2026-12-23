import assert from "node:assert/strict";
import { test } from "node:test";
import { loadRepo, useToken, type BrowserRepo } from "../src/reader/github.ts";

const at = "2026-01-01T00:00:00.000Z";

test("contributors vazio do GitHub não interrompe a leitura do repositório", async () => {
  const repo: BrowserRepo = {
    branch: "main",
    sizeKb: 1,
    language: "TypeScript",
    facts: { fullName: "demo/portfolio", url: "https://github.com/demo/portfolio", description: null, isPrivate: false, isFork: false, archived: false, stars: 0, licenseSpdx: null, topics: [], homepage: null, createdAt: at, pushedAt: at }
  };
  const real = globalThis.fetch;
  useToken();
  globalThis.fetch = (async (input: string | URL) => {
    const url = String(input);
    if (url.endsWith("/contributors?per_page=50")) return new Response(null, { status: 204 });
    if (url.endsWith("/branches/main")) return Response.json({ commit: { sha: "a".repeat(40) } });
    if (url.includes("/git/trees/") && url.endsWith("?recursive=1")) return Response.json({ truncated: false, tree: [{ path: "README.md", size: 8, type: "blob", mode: "100644" }, { path: "src/index.ts", size: 20, type: "blob", mode: "100644" }] });
    if (url.endsWith("/README.md")) return new Response("# demo\n", { status: 200 });
    if (url.endsWith("/src/index.ts")) return new Response("export const ok = true;\n", { status: 200 });
    throw new Error(`URL inesperada: ${url}`);
  }) as typeof fetch;
  try {
    const read = await loadRepo(repo, () => {});
    assert.deepEqual(read.contributors, []);
    assert.equal(read.sha, "a".repeat(40));
    assert.ok(read.files.some((f) => f.path === "README.md" && f.text));
  } finally {
    globalThis.fetch = real;
  }
});
