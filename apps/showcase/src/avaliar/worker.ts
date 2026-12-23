// Fora da thread da tela: a animação continua fluida enquanto o motor trabalha.
import rawMethod from "../../../../methodology/saf/v1.0.0.yaml?raw";
import rawProgress from "../../../../methodology/progression/v1.0.0.yaml?raw";
import { parseMethodology } from "../../../../packages/engine/src/methodology.ts";
import { assess } from "../../../../packages/engine/src/orchestrator.ts";
import { attribute, attributable, competences, level, parseProgression, xpEvents, type Role } from "../../../../packages/engine/src/recognition.ts";
import { Snapshot } from "../../../../packages/engine/src/snapshot.ts";
import type { Assessment } from "../../../../packages/engine/src/types.ts";
import { loadProfile, loadRepo, UserError } from "./github.ts";
import type { FromWorker, ProjectResult, Totals } from "./types.ts";

const methodology = parseMethodology(rawMethod), progression = parseProgression(rawProgress);
const LIMIT = 6;
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
const lean = (a: Assessment): Assessment => ({ ...a, criteria: a.criteria.map((c) => ({ ...c, evidence: c.evidence.slice(0, 4) })) });

function totals(done: ProjectResult[]): Totals {
  const own = done.filter((p) => attributable(p.role));
  const sampled = own.some((p) => p.assessment.limitations.some((l) => l.pt.includes("amostra")));
  const xp = new Map<string, number>(); const won = new Map<string, string>();
  for (const p of own) for (const e of xpEvents(progression, p.assessment, p.role)) { if (!xp.has(e.key)) xp.set(e.key, e.xp); if (e.kind === "achievement" && !won.has(e.ref)) won.set(e.ref, p.name); }
  const l = level(progression, [...xp.values()].reduce((a, b) => a + b, 0));
  return { competences: competences(done.map((p) => ({ role: p.role, assessment: p.assessment }))).map((c) => ({ id: c.id, score: c.score, projects: c.projects, confidence: sampled && c.confidence === "high" ? "medium" as const : c.confidence })), level: l.level, tier: l.tier.id, xp: l.xp, floor: l.floor, next: l.next,
    achievements: progression.achievements.map((a) => ({ name: a.name.pt, rule: a.rule.pt, project: won.get(a.id) ?? null })), evidence: done.reduce((s, p) => s + p.assessment.criteria.reduce((n, c) => n + (c.status === "scored" ? c.evidence.length : 0), 0), 0) };
}
self.onmessage = async (ev: MessageEvent<{ login: string }>) => {
  try {
    const u = await loadProfile(ev.data.login), chosen = u.own.slice(0, LIMIT);
    post({ type: "profile", login: u.login, name: u.name, avatarUrl: u.avatarUrl, forks: u.forks, total: u.total, others: Math.max(0, u.own.length - chosen.length), projects: chosen.map((r) => r.facts.fullName.split("/")[1]!) });
    if (!chosen.length) throw new UserError("empty", "Esse perfil não tem repositórios públicos próprios para ler. Forks não contam como obra da pessoa.");
    const done: ProjectResult[] = [];
    let partial = false;
    for (const r of chosen) {
      const name = r.facts.fullName.split("/")[1]!;
      post({ type: "reading", project: name, done: 0, total: 0 });
      try {
        const x = await loadRepo(r, (d, t) => { if (d % 5 === 0 || d === t) post({ type: "reading", project: name, done: d, total: t }); });
        const snap = new Snapshot({ ...r.facts, history: { contributors: x.contributors } }, x.sha, x.files, x.truncated, true);
        const a = await assess(snap, { methodology, depth: "index" }), at = attribute(u.login, { owner: u.login, isFork: false, contributors: x.contributors });
        const role: Role = at.role;
        done.push({ name, url: r.facts.url, description: r.facts.description, role, share: at.share, assessment: lean(a) });
        post({ type: "project", project: done.at(-1)!, totals: totals(done) });
      } catch (e) {
        if (e instanceof UserError && e.kind === "limit" && !done.length) throw e;
        post({ type: "skipped", project: name, reason: e instanceof UserError ? e.message : "Este projeto não pôde ser lido." });
        if (e instanceof UserError && e.kind === "limit") { post({ type: "partial", message: e.message }); break; }
        if (!partial) { partial = true; post({ type: "partial", message: "Alguns projetos não puderam ser lidos agora. Tente de novo para completar a carta." }); }
        if (!(e instanceof UserError)) console.error(e);
      }
    }
    if (!done.length) throw new UserError("net", "Nenhum projeto pôde ser lido agora. Tente de novo em instantes.");
    post({ type: "done" });
  } catch (e) { if (!(e instanceof UserError)) console.error(e); post({ type: "error", message: e instanceof UserError ? e.message : "Algo falhou durante a leitura. Tente de novo." }); }
};
