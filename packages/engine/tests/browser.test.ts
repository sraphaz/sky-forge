import assert from "node:assert/strict";
import * as node from "node:crypto";
import { posix } from "node:path";
import { test } from "node:test";
import { createHash } from "../browser/crypto.ts";
import * as shim from "../browser/path.ts";
test("sha-256 do navegador é idêntico ao do Node em todos os limites de bloco", () => {
  for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 1000, 70_001]) { const s = "ção✦x".repeat(n).slice(0, n); assert.equal(createHash("sha256").update(s).digest("hex"), node.createHash("sha256").update(s).digest("hex"), String(n)); }
});
test("caminhos do navegador equivalem a path.posix", () => {
  for (const [a, b] of [["src/a", "../b.ts"], ["src", "./x/../y"], [".", "./z"], ["a/b/c", "../../d"]] as const) assert.equal(shim.posix.normalize(shim.posix.join(a, b)), posix.normalize(posix.join(a, b)));
  for (const p of ["a.ts", "x/y/z.ts"]) assert.equal(shim.posix.dirname(p), posix.dirname(p));
});
