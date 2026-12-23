import type { Project } from "../project.ts";
import type { Classification, Confidence, EvidenceDraft, EvidenceType, Finding, Text } from "../types.ts";

export interface VulnerabilitySource {
  /** Nomes de pacotes com vulnerabilidade publicada, ou null se a consulta falhou. */
  check(pkgs: { name: string; version: string; ecosystem: string }[]): Promise<{ name: string; version: string; ids: string[] }[] | null>;
}
export interface EvalContext { p: Project; cls: Classification; now: Date; vulnerabilities?: VulnerabilitySource }
export type Evaluator = (ctx: EvalContext) => Finding | Promise<Finding>;

export const T = (pt: string, en: string): Text => ({ pt, en });
export const scored = (score: number, rationale: Text, evidence: EvidenceDraft[], confidence: Confidence = "high"): Finding =>
  ({ status: "scored", score, rationale, evidence: evidence.slice(0, 8), confidence });
export const insufficient = (rationale: Text, evidence: EvidenceDraft[] = []): Finding =>
  ({ status: "insufficient_evidence", rationale, evidence, confidence: "low" });
export const notApplicable = (rationale: Text): Finding => ({ status: "not_applicable", rationale, evidence: [], confidence: "high" });

export const fileEv = (path: string, line?: number, excerpt?: string, type: EvidenceType = "file"): EvidenceDraft =>
  ({ type, path, ...(line ? { startLine: line, endLine: line } : {}), ...(excerpt ? { excerpt } : {}) });
/** Ausência também precisa de rastro: aponta para o que foi procurado, no commit analisado. */
export const absence = (pt: string, en: string): EvidenceDraft => ({ type: "repository", note: T(`Procurado e não encontrado: ${pt}`, `Searched and not found: ${en}`) });
export const hits = (list: { path: string; line: number; text: string }[], type: EvidenceType = "file"): EvidenceDraft[] =>
  list.map((h) => fileEv(h.path, h.line, h.text, type));
export const clamp = (n: number, lo = 0, hi = 4) => Math.max(lo, Math.min(hi, n));
