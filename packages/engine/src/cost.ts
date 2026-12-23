import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { Methodology, Text } from "./types.ts";

export interface SizeClass { id: string; max_source_kb: number; credits: number; one_off_cents: number; tokens_in_per_agent: number; tokens_out_per_agent: number }
export interface Plan {
  id: string; name: Text; price_cents: number; interval: "month" | null; credits: number; features: string[];
  limits: { private_repositories: number; members: number; concurrent_runs: number; index_runs_per_day: number };
}
export interface Commercial {
  version: string; currency: string; hypothesis: boolean; fx: { usd_brl: number }; plans: Plan[]; size_classes: SizeClass[];
  /** Abatimento de uma análise avulsa recente no primeiro mês da assinatura. */
  upgrade?: { days: number; max_discount_cents: number };
  ai: { default_model: string; prices: Record<string, { input: number; output: number }>; max_run_usd: number; retries_reserved: number };
  retention: { private_evidence_days: number; finished_job_days: number; session_days: number };
}
export const loadCommercial = (root: string, version = 3): Commercial => parse(readFileSync(join(root, "commercial", `v${version}.yaml`), "utf8")) as Commercial;

export function usd(c: Commercial, model: string, input: number, output: number): number {
  const p = c.ai.prices[model];
  if (!p) throw new Error(`Modelo sem preço configurado: ${model}`);
  return (input * p.input + output * p.output) / 1e6;
}
export interface Estimate { sizeClass: string; credits: number; oneOffCents: number; maxInputTokens: number; maxOutputTokens: number; maxUsd: number; model: string; agents: number; commercialVersion: string }

/** Teto, não palpite: a execução para antes de ultrapassar estes limites. */
export function estimate(c: Commercial, m: Methodology, sourceBytes: number, model = c.ai.default_model): Estimate {
  const cls = c.size_classes.find((s) => sourceBytes / 1024 <= s.max_source_kb);
  if (!cls) throw new RangeError("Repositório acima do limite analisável.");
  const agents = new Set(m.criteria.filter((x) => x.method !== "deterministic").map((x) => x.agent)).size;
  const tries = 1 + c.ai.retries_reserved;
  const inp = cls.tokens_in_per_agent * agents, out = cls.tokens_out_per_agent * agents;
  return { sizeClass: cls.id, credits: cls.credits, oneOffCents: cls.one_off_cents, maxInputTokens: inp, maxOutputTokens: out,
    maxUsd: Math.min(c.ai.max_run_usd, Math.round(usd(c, model, inp, out) * tries * 1e4) / 1e4), model, agents, commercialVersion: c.version };
}
