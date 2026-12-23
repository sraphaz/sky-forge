import assert from "node:assert/strict";
import { test } from "node:test";
import { renderUnion } from "../src/union.ts";

test("competência sem evidência não é desenhada como nota mínima", () => {
  const svg = renderUnion(["Ana", "Bia"], [
    { label: "Alpha", scores: [null, 80], holder: 1, who: "Bia" },
    { label: "Beta", scores: [60, 70], holder: "both", who: "em comum" },
    { label: "Gamma", scores: [40, 50], holder: 0, who: "Ana" },
  ], "teste", "u");
  assert.doesNotMatch(svg, /<polygon points="380\.0,256\.0 /);
  assert.doesNotMatch(svg, /M380\.0 256\.0L/);
});
