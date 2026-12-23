export type Lang = "pt" | "en";
export type Text = { pt: string; en: string };
export type Depth = "index" | "deep";
export type Method = "deterministic" | "semantic" | "hybrid";
export type Confidence = "high" | "medium" | "low";
export type CriterionStatus = "scored" | "not_applicable" | "insufficient_evidence";

export type Trait =
  | "files" | "source" | "substantial" | "dependencies" | "runnable" | "service" | "ui" | "ci"
  | "ai" | "agentic" | "public" | "collaborative" | "user_data" | "open_license" | "community";

export type ProjectKind = "library" | "cli" | "application" | "service" | "content" | "community_platform" | "experiment";
export type Stage = "experimental" | "developing" | "stable" | "dormant" | "archived";

export interface Dimension { id: string; weight: number; name: Text }
export interface Criterion {
  id: string; dimension: string; weight: number; depth: Depth; method: Method; agent: string;
  requires: Trait; name: Text; rubric: { pt: string[]; en: string[] }; recommendation: Text;
  effort: "S" | "M" | "L"; deterministic_cap?: number; needs_source_evidence?: boolean;
}
export interface Theme { id: string; name: Text; criteria: string[]; requires_trait?: Trait; closed?: Text }
export interface Methodology {
  id: string; version: string; status: string; published_at: string; license: string; hash: string;
  aggregate: { min_coverage: number; min_dimension_coverage: number; essential_dimensions: string[]; depths: Depth[] };
  dimensions: Dimension[]; criteria: Criterion[];
  rankings: { min_coverage: number; min_cohort: number; themes: Theme[] };
}

export type EvidenceType =
  | "repository" | "file" | "readme" | "adr" | "test" | "pipeline" | "release" | "issue" | "pull_request" | "external";
export interface Evidence {
  type: EvidenceType;
  commit: string;
  path?: string; startLine?: number; endLine?: number;
  url?: string; excerpt?: string;
  note?: Text;
  contentHash?: string;
  collectedAt: string;
  extraction: string;        // ex.: "deterministic:tests" ou "semantic:claude-…"
}
/** Evidência antes de receber proveniência (commit, data, hash). */
export type EvidenceDraft = Pick<Evidence, "type"> & Partial<Pick<Evidence, "path" | "startLine" | "endLine" | "url" | "excerpt" | "note">>;

export interface Finding {
  status: CriterionStatus; score?: number; rationale: Text; evidence: EvidenceDraft[]; confidence: Confidence;
}
export interface CriterionResult {
  criterionId: string; dimension: string; weight: number; methodologyVersion: string;
  status: CriterionStatus; score: number | null; rationale: Text; evidence: Evidence[];
  confidence: Confidence | null; origin: Method; agent: string; agentVersion: string; model: string | null;
  recommendation: Text | null;
}
export interface DimensionScore {
  dimension: string; score: number | null; coverage: number; applicable: boolean;
  confidence: Confidence | null; scored: number; applicableCount: number;
}
export interface Aggregate {
  eligible: boolean; score: number | null; coverage: number; confidence: Confidence | null;
  range: { low: number; high: number } | null; blockers: Text[];
}
export interface Recommendation {
  criterionId: string; priority: number; gain: number; effort: "S" | "M" | "L"; text: Text; evidence: Evidence[];
}
export interface ImpactClaim {
  stage: "declared" | "potential" | "demonstrated"; statement: string | null; note: Text; evidence: Evidence[];
}
export interface Classification {
  kind: ProjectKind; stage: Stage; traits: Trait[]; languages: { name: string; bytes: number }[];
  sourceFiles: number; sourceBytes: number; testFiles: number; frameworks: string[]; reasons: Text[];
}
export interface Assessment {
  engineVersion: string; methodology: { id: string; version: string; hash: string; status: string };
  depth: Depth; repository: string; commit: string; isPrivate: boolean; treeFingerprint: string;
  classification: Classification; criteria: CriterionResult[]; dimensions: DimensionScore[]; aggregate: Aggregate;
  recommendations: Recommendation[]; impact: ImpactClaim[]; limitations: Text[];
  usage: Usage; createdAt: string;
}
export interface Usage { inputTokens: number; outputTokens: number; usd: number; calls: number; model: string | null }
