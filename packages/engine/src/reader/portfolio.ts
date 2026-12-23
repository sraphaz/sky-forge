import { assess } from "../orchestrator.ts";
import { attribute, attributable, competences, level, xpEvents, type Progression, type Role } from "../recognition.ts";
import { readPurpose, type Purpose } from "../humanity.ts";
import { Snapshot } from "../snapshot.ts";
import type { Assessment, Confidence, Methodology } from "../types.ts";
import { loadProfile, loadRepo, UserError } from "./github.ts";

/** Leitura de um perfil público, igual no site e na ação que atualiza o README. */
export interface ProjectResult { name: string; url: string; description: string | null; role: Role; share: number | null; assessment: Assessment; purpose: Purpose }
export interface Totals { competences: { id: string; score: number; projects: number; confidence: Confidence }[]; level: number; tier: string; xp: number; floor: number; next: number | null; achievements: { name: string; rule: string; project: string | null }[]; evidence: number }
export interface ProfileInfo { login: string; name: string; avatarUrl: string; forks: number; total: number; others: number; projects: string[]; profileRepo: string | null }
export type ReadEvent =
  | ({ type: "profile" } & ProfileInfo) | { type: "reading"; project: string; done: number; total: number } | { type: "project"; project: ProjectResult; totals: Totals }
  | { type: "skipped"; project: string; reason: string } | { type: "partial"; message: string; stopped: boolean };
export interface Portfolio { info: ProfileInfo; projects: ProjectResult[]; totals: Totals; at: number; note?: string; stopped?: boolean }
export const EMPTY: Totals = { competences: [], level: 1, tier: "explorer", xp: 0, floor: 0, next: null, achievements: [], evidence: 0 };
const lean = (a: Assessment): Assessment => ({ ...a, criteria: a.criteria.map((c) => ({ ...c, evidence: c.evidence.slice(0, 4) })) });

export function totals(done: ProjectResult[], progression: Progression): Totals {
  const own = done.filter((p) => attributable(p.role));
  const sampled = own.some((p) => p.assessment.limitations.some((l) => l.pt.includes("amostra")));
  const xp = new Map<string, number>(); const won = new Map<string, string>();
  for (const p of own) for (const e of xpEvents(progression, p.assessment, p.role)) { if (!xp.has(e.key)) xp.set(e.key, e.xp); if (e.kind === "achievement" && !won.has(e.ref)) won.set(e.ref, p.name); }
  const l = level(progression, [...xp.values()].reduce((a, b) => a + b, 0));
  return { competences: competences(done.map((p) => ({ role: p.role, assessment: p.assessment }))).map((c) => ({ id: c.id, score: c.score, projects: c.projects, confidence: sampled && c.confidence === "high" ? "medium" as const : c.confidence })), level: l.level, tier: l.tier.id, xp: l.xp, floor: l.floor, next: l.next,
    achievements: progression.achievements.map((a) => ({ name: a.name.pt, rule: a.rule.pt, project: won.get(a.id) ?? null })), evidence: done.reduce((s, p) => s + p.assessment.criteria.reduce((n, c) => n + (c.status === "scored" ? c.evidence.length : 0), 0), 0) };
}
export async function readPortfolio(login: string, o: { methodology: Methodology; progression: Progression; limit: number }, post: (e: ReadEvent) => void): Promise<Portfolio> {
  const u = await loadProfile(login), chosen = u.own.slice(0, o.limit);
  const info: ProfileInfo = { login: u.login, name: u.name, avatarUrl: u.avatarUrl, forks: u.forks, total: u.total, others: Math.max(0, u.own.length - chosen.length), projects: chosen.map((r) => r.facts.fullName.split("/")[1]!), profileRepo: u.profileRepo };
  post({ type: "profile", ...info });
  if (!chosen.length) throw new UserError("empty", "Esse perfil não tem repositórios públicos próprios para ler. Forks não contam como obra da pessoa.");
  const p: Portfolio = { info, projects: [], totals: EMPTY, at: Date.now() };
  const failed: string[] = [];
  for (const r of chosen) {
    const name = r.facts.fullName.split("/")[1]!;
    post({ type: "reading", project: name, done: 0, total: 0 });
    try {
      const x = await loadRepo(r, (d, t) => { if (d % 5 === 0 || d === t) post({ type: "reading", project: name, done: d, total: t }); });
      const snap = new Snapshot({ ...r.facts, history: { contributors: x.contributors } }, x.sha, x.files, x.truncated, true);
      const a = await assess(snap, { methodology: o.methodology, depth: "index" }), at = attribute(u.login, { owner: u.login, isFork: false, contributors: x.contributors });
      p.projects.push({ name, url: r.facts.url, description: r.facts.description, role: at.role, share: at.share, assessment: lean(a), purpose: readPurpose(snap, a) });
      p.totals = totals(p.projects, o.progression);
      post({ type: "project", project: p.projects.at(-1)!, totals: p.totals });
    } catch (e) {
      const known = e instanceof UserError ? e : null;
      if (known?.kind === "limit" && !p.projects.length) throw e;
      post({ type: "skipped", project: name, reason: known?.message ?? "Este projeto não pôde ser lido." });
      if (known?.kind === "limit") { p.note = known.message; p.stopped = true; break; }
      if (known?.kind !== "empty") failed.push(name);
      if (!known) console.error(e);
    }
  }
  if (!p.projects.length) throw new UserError("net", "Nenhum projeto pôde ser lido agora. Tente de novo em instantes.");
  if (!p.note && failed.length) p.note = `Não foi possível ler ${failed.join(", ")} agora. Recarregue para tentar de novo.`;
  if (p.note) post({ type: "partial", message: p.note, stopped: !!p.stopped });
  return p;
}
