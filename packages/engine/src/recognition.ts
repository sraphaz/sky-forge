import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { people } from "./project.ts";
import type { Assessment, Methodology, Text, Theme } from "./types.ts";

// ── Rankings ────────────────────────────────────────────────────────
export interface ThemeScore { theme: string; eligible: boolean; score: number | null; coverage: number; cohort: string; reason: Text | null }
/** Só a análise inicial entra. Uma análise paga recusa-se a produzir nota de ranking. */
export function themeScore(m: Methodology, theme: Theme, a: Assessment): ThemeScore {
  if (a.depth !== "index") throw new Error("rankings usam somente a análise inicial");
  const cohort = `${a.classification.kind}/${maturityBand(a)}`;
  const no = (reason: Text, coverage = 0): ThemeScore => ({ theme: theme.id, eligible: false, score: null, coverage, cohort, reason });
  if (theme.closed) return no(theme.closed);
  if (a.isPrivate) return no({ pt: "Repositórios privados não participam.", en: "Private repositories do not take part." });
  if (theme.requires_trait && !a.classification.traits.includes(theme.requires_trait)) return no({ pt: "O projeto não tem a característica deste tema.", en: "The project lacks this theme's defining trait." });
  const mine = a.criteria.filter((c) => theme.criteria.includes(c.criterionId) && c.status !== "not_applicable");
  const scored = mine.filter((c) => c.status === "scored");
  const wa = mine.reduce((s, c) => s + c.weight, 0), ws = scored.reduce((s, c) => s + c.weight, 0);
  const coverage = wa ? ws / wa : 0;
  // Menos da metade dos critérios aplicáveis deixaria o tema fácil demais de liderar.
  if (mine.length < theme.criteria.length / 2) return no({ pt: "Poucos critérios deste tema se aplicam ao projeto.", en: "Too few of this theme's criteria apply to the project." }, coverage);
  if (coverage < m.rankings.min_coverage) return no({ pt: `Cobertura de ${Math.round(coverage * 100)}%, abaixo do mínimo.`, en: `Coverage of ${Math.round(coverage * 100)}%, below the minimum.` }, coverage);
  return { theme: theme.id, eligible: true, score: Math.round((1000 * scored.reduce((s, c) => s + c.weight * c.score! / 4, 0)) / ws) / 10, coverage, cohort, reason: null };
}
export const maturityBand = (a: Assessment) => (["experimental", "developing"].includes(a.classification.stage) ? "emerging" : a.classification.stage === "stable" ? "established" : "inactive");
/** Empates dividem posição; ninguém é desempatado por estrelas, data ou plano. */
export function rank<T extends { score: number }>(entries: T[]): (T & { position: number })[] {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  let pos = 0;
  return sorted.map((e, i) => { if (i === 0 || e.score !== sorted[i - 1]!.score) pos = i + 1; return { ...e, position: pos }; });
}

// ── Atribuição ──────────────────────────────────────────────────────
export type Role = "author" | "maintainer" | "collaborator" | "contributor" | "fork" | "unverified";
export function attribute(login: string, repo: { owner: string; isFork: boolean; contributors?: { login: string; contributions: number; bot: boolean }[] }): { role: Role; share: number | null; note: Text } {
  const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  if (repo.isFork) return { role: "fork", share: null, note: { pt: "Fork: o conteúdo original não é atribuído a este perfil.", en: "Fork: the original content is not attributed to this profile." } };
  const humans = repo.contributors && people(repo.contributors);
  if (!humans?.length) return { role: "unverified", share: null, note: { pt: "Contribuições não verificadas.", en: "Contributions not verified." } };
  const total = humans.reduce((s, c) => s + c.contributions, 0);
  const share = (humans.find((c) => eq(c.login, login))?.contributions ?? 0) / total;
  const owns = eq(repo.owner, login);
  if (share === 0) return { role: "unverified", share, note: owns ? { pt: "Titular da conta, sem commits associados ao login. Competências não são atribuídas.", en: "Account owner, with no commits linked to the login. Skills are not attributed." } : { pt: "Sem contribuição identificada.", en: "No contribution identified." } };
  if (humans.length === 1) return { role: "author", share, note: { pt: "Única pessoa com commits associados.", en: "Only person with linked commits." } };
  if (owns && share >= 0.5) return { role: "maintainer", share, note: { pt: "Mantém o projeto e responde pela maior parte dos commits.", en: "Maintains the project and accounts for most commits." } };
  return owns || share >= 0.2 ? { role: "collaborator", share, note: { pt: "Projeto colaborativo: o resultado é da equipe.", en: "Collaborative project: the result belongs to the team." } } : { role: "contributor", share, note: { pt: "Contribuição pontual.", en: "Occasional contribution." } };
}
export const attributable = (r: Role) => r === "author" || r === "maintainer";

export const COMPETENCES: { id: string; criteria: string[]; name: Text }[] = [
  { id: "engineering", criteria: ["A1", "A2", "A3", "A4", "A5", "A6"], name: { pt: "Engenharia", en: "Engineering" } },
  { id: "architecture", criteria: ["B1", "B2", "B3", "B4", "B5"], name: { pt: "Arquitetura", en: "Architecture" } },
  { id: "security", criteria: ["C1", "C3", "C4", "C5"], name: { pt: "Segurança", en: "Security" } },
  { id: "communication", criteria: ["D1", "D4", "F4"], name: { pt: "Documentação", en: "Documentation" } },
  { id: "specification", criteria: ["E1", "E2", "E3", "E4", "B3"], name: { pt: "Concepção e especificação", en: "Conception and specification" } },
  { id: "autonomy", criteria: ["F1", "F2", "F3", "F5"], name: { pt: "Autonomia e acesso", en: "Autonomy and access" } },
  { id: "efficiency", criteria: ["G1", "G2", "G3", "G4"], name: { pt: "Eficiência", en: "Efficiency" } },
];
export interface Competence { id: string; name: Text; score: number; projects: number; confidence: "high" | "medium" | "low" }
/** Média dos três melhores projetos próprios: mostra o que a pessoa já demonstrou, sem punir quem publica rascunhos. */
export function competences(items: { role: Role; assessment: Assessment }[]): Competence[] {
  const own = items.filter((i) => attributable(i.role));
  return COMPETENCES.flatMap((c) => {
    const scores = own.flatMap(({ assessment: a }) => {
      const rs = a.criteria.filter((r) => c.criteria.includes(r.criterionId) && r.status === "scored");
      const w = rs.reduce((s, r) => s + r.weight, 0);
      return rs.length >= 2 ? [(100 * rs.reduce((s, r) => s + r.weight * r.score! / 4, 0)) / w] : [];
    }).sort((a, b) => b - a);
    if (!scores.length) return [];
    const top = scores.slice(0, 3);
    return [{ id: c.id, name: c.name, score: Math.round(top.reduce((a, b) => a + b, 0) / top.length), projects: scores.length, confidence: scores.length >= 3 ? "high" as const : scores.length === 2 ? "medium" as const : "low" as const }];
  });
}

// ── Progressão ──────────────────────────────────────────────────────
export interface Progression {
  version: string;
  xp: { criterion_milestones: Record<string, number>; max_criterion_xp_per_repository: number; max_repositories_counted: number; achievement: number };
  levels: { base: number; exponent: number; max: number };
  tiers: { id: string; from: number; to: number; name: Text }[];
  achievements: { id: string; when: Record<string, number>; name: Text; rule: Text }[];
}
export const parseProgression = (raw: string): Progression => parse(raw) as Progression;
export const loadProgression = (root: string, version = "1.0.0"): Progression => parseProgression(readFileSync(join(root, "methodology", "progression", `v${version}.yaml`), "utf8"));
export interface XpEvent { key: string; kind: "milestone" | "achievement"; ref: string; repository: string; fingerprint: string; xp: number }

/** Eventos possíveis para uma avaliação. A chave é estável: gravar de novo não concede XP outra vez. */
export function xpEvents(g: Progression, a: Assessment, role: Role): XpEvent[] {
  if (a.depth !== "index" || a.isPrivate || !attributable(role)) return [];
  const repository = a.repository.toLowerCase(), fingerprint = a.treeFingerprint;
  const score = new Map(a.criteria.filter((c) => c.status === "scored").map((c) => [c.criterionId, c.score!]));
  const out: XpEvent[] = [];
  let spent = 0;
  for (const [id, s] of [...score].sort()) for (const [level, xp] of Object.entries(g.xp.criterion_milestones)) if (s >= Number(level) && spent + xp <= g.xp.max_criterion_xp_per_repository) {
    spent += xp;
    out.push({ key: `milestone:${repository}:${id}:${level}`, kind: "milestone", ref: `${id}:${level}`, repository, fingerprint, xp });
  }
  // Conquista vale uma vez por pessoa, não por repositório.
  for (const x of g.achievements) if (Object.entries(x.when).every(([id, min]) => (score.get(id) ?? -1) >= min)) out.push({ key: `achievement:${x.id}`, kind: "achievement", ref: x.id, repository, fingerprint, xp: g.xp.achievement });
  return out;
}
export const xpForLevel = (g: Progression, n: number) => Math.ceil(g.levels.base * (n - 1) ** g.levels.exponent);
export function level(g: Progression, xp: number) {
  let n = 1;
  while (n < g.levels.max && xpForLevel(g, n + 1) <= xp) n++;
  const tier = g.tiers.find((t) => n >= t.from && n <= t.to)!;
  return { level: n, tier, xp, floor: xpForLevel(g, n), next: n < g.levels.max ? xpForLevel(g, n + 1) : null };
}
