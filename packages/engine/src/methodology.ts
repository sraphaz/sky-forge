import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { Methodology } from "./types.ts";

const TRAITS = new Set(["files", "source", "substantial", "dependencies", "runnable", "service", "ui", "ci", "ai", "agentic", "public", "collaborative", "user_data", "open_license", "community"]);

export function parseMethodology(raw: string): Methodology {
  const m = parse(raw) as Methodology;
  const errors: string[] = [];
  const dims = new Set(m.dimensions.map((d) => d.id));
  const total = m.dimensions.reduce((s, d) => s + d.weight, 0);
  if (Math.abs(total - 100) > 1e-9) errors.push(`pesos das dimensões somam ${total}, esperado 100`);
  const ids = new Set<string>();
  for (const c of m.criteria) {
    if (ids.has(c.id)) errors.push(`${c.id}: duplicado`);
    ids.add(c.id);
    if (!dims.has(c.dimension)) errors.push(`${c.id}: dimensão inexistente ${c.dimension}`);
    if (!(c.weight > 0)) errors.push(`${c.id}: peso inválido`);
    if (!TRAITS.has(c.requires)) errors.push(`${c.id}: requires desconhecido ${c.requires}`);
    if (c.rubric.pt.length !== 5 || c.rubric.en.length !== 5) errors.push(`${c.id}: rubrica precisa de 5 níveis (0 a 4)`);
    if (c.depth === "index" && c.method === "semantic") errors.push(`${c.id}: análise inicial não pode depender só de avaliação semântica`);
  }
  for (const d of m.aggregate.essential_dimensions) if (!dims.has(d)) errors.push(`dimensão essencial inexistente ${d}`);
  for (const t of m.rankings.themes) {
    for (const id of t.criteria) {
      const c = m.criteria.find((x) => x.id === id);
      if (!c) errors.push(`ranking ${t.id}: critério inexistente ${id}`);
      else if (c.depth !== "index") errors.push(`ranking ${t.id}: ${id} só existe na análise paga`);
    }
  }
  if (errors.length) throw new Error(`Metodologia inválida:\n- ${errors.join("\n- ")}`);
  m.hash = createHash("sha256").update(raw.replace(/\r\n/g, "\n")).digest("hex");
  return m;
}

export function loadMethodology(root: string, version?: string): Methodology {
  const dir = join(root, "methodology", "saf");
  const files = readdirSync(dir).filter((f) => /^v\d+\.\d+\.\d+\.yaml$/.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const file = version ? `v${version}.yaml` : files.at(-1);
  if (!file || !files.includes(file)) throw new Error(`Metodologia não encontrada: ${version ?? "nenhuma"}`);
  return parseMethodology(readFileSync(join(dir, file), "utf8"));
}
