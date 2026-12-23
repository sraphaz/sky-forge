import { EVALUATORS } from "./evaluators/index.ts";
import { redactSecrets } from "./evaluators/technical.ts";
import { insufficient, T, type EvalContext, type VulnerabilitySource } from "./evaluators/support.ts";
import { impactClaims, recommend, reconcile } from "./consistency.ts";
import { classify, Project } from "./project.ts";
import { aggregate, scoreDimensions } from "./scoring.ts";
import { Budget, buildPrompt, mergeHybrid, outputSchema, PROMPT_VERSION, ProviderError, validateOutput, type ModelProvider } from "./semantic.ts";
import type { Snapshot } from "./snapshot.ts";
import type { Assessment, Criterion, CriterionResult, Depth, Evidence, Finding, Methodology, Text } from "./types.ts";

export const ENGINE_VERSION = "0.1.0";
export type StageId = "inventory" | "deterministic" | "semantic" | "consistency" | "report";
export interface RunOptions {
  methodology: Methodology; depth: Depth; now?: Date; signal?: AbortSignal;
  provider?: ModelProvider; budget?: Budget; tokensInPerAgent?: number; tokensOutPerAgent?: number;
  concurrency?: number; callTimeoutMs?: number; retries?: number; vulnerabilities?: VulnerabilitySource;
  /** Resultados semânticos já pagos, por agente. Uma retomada não chama o modelo de novo. */
  checkpoint?: Record<string, unknown>;
  onStage?: (stage: StageId, detail: { done: number; total: number }) => void;
  onCheckpoint?: (agent: string, json: unknown) => void;
}

export async function assess(snap: Snapshot, o: RunOptions): Promise<Assessment> {
  const now = o.now ?? new Date();
  const m = o.methodology;
  const p = new Project(snap);
  const cls = classify(p, now);
  o.onStage?.("inventory", { done: 1, total: 1 });

  const inScope = m.criteria.filter((c) => o.depth === "deep" || c.depth === "index");
  const applicable = inScope.filter((c) => cls.traits.includes(c.requires));
  const findings = new Map<string, Finding & { origin: Criterion["method"]; model: string | null }>();
  const ctx: EvalContext = { p, cls, now, ...(o.vulnerabilities ? { vulnerabilities: o.vulnerabilities } : {}) };
  let done = 0;
  for (const c of applicable) {
    o.signal?.throwIfAborted();
    const run = EVALUATORS[c.id];
    let f: Finding = run ? await run(ctx) : { status: "insufficient_evidence", rationale: NEEDS_MODEL, evidence: [], confidence: "low" };
    if (f.status === "scored" && c.deterministic_cap != null) f.score = Math.min(f.score!, c.deterministic_cap);
    if (p.snap.partial && p.readme && p.readme.text == null && README.has(c.id)) { f = insufficient(T("O README existe, mas não pôde ser lido.", "The README exists but could not be read.")); }
    // Procura por ocorrência em parte dos arquivos não prova ausência no resto.
    if (p.snap.partial && p.readShare < 0.98 && f.status === "scored" && SAMPLED.has(c.id)) {
      const n = p.source.filter((x) => x.text != null).length;
      f.confidence = "low";
      f.rationale = { pt: `${f.rationale.pt} Leitura por amostra: ${n} de ${p.source.length} arquivos.`, en: `${f.rationale.en} Sampled reading: ${n} of ${p.source.length} files.` };
    }
    findings.set(c.id, { ...f, origin: c.method === "semantic" ? "semantic" : "deterministic", model: null });
    o.onStage?.("deterministic", { done: ++done, total: applicable.length });
  }

  const limitations: Text[] = [{ pt: "A metodologia é provisória: pesos e limiares ainda passam por calibração.", en: "The methodology is provisional: weights and thresholds are still being calibrated." }];
  if (o.depth === "deep") await semanticStage(p, cls, applicable, findings, o, limitations);
  else limitations.push({ pt: "Análise inicial: sinais automáticos, sem leitura semântica do código nem histórico de issues.", en: "Initial analysis: automatic signals, with no semantic reading of the code or issue history." });
  if (snap.partial && p.readShare < 0.98) limitations.push({ pt: `Leitura por amostra: ${Math.round(p.readShare * 100)}% dos arquivos de código tiveram o conteúdo lido.`, en: `Sampled reading: the content of ${Math.round(p.readShare * 100)}% of source files was read.` });
  if (snap.truncated) limitations.push({ pt: "Repositório grande: parte dos arquivos não foi lida.", en: "Large repository: some files were not read." });

  const at = now.toISOString();
  const urlFor = (e: { path?: string | undefined; startLine?: number | undefined; endLine?: number | undefined }) => e.path && !snap.facts.isPrivate
    ? `${snap.facts.url}/blob/${snap.commit}/${e.path.split("/").map(encodeURIComponent).join("/")}${e.startLine ? `#L${e.startLine}${e.endLine && e.endLine !== e.startLine ? `-L${e.endLine}` : ""}` : ""}` : undefined;
  const raw = inScope.map((c): CriterionResult => {
    const f = findings.get(c.id);
    const base = { criterionId: c.id, dimension: c.dimension, weight: c.weight, methodologyVersion: m.version, agent: c.agent, agentVersion: `${ENGINE_VERSION}/p${PROMPT_VERSION}` };
    if (!f) return { ...base, status: "not_applicable", score: null, rationale: NOT_APPLICABLE[c.requires] ?? { pt: "Critério não se aplica a este tipo de projeto.", en: "Criterion does not apply to this kind of project." }, evidence: [], confidence: null, origin: "deterministic", model: null, recommendation: null };
    const evidence = f.evidence.map((e): Evidence => {
      const hash = e.path ? snap.hash(e.path) : undefined, url = e.url ?? urlFor(e);
      return { ...e, ...(e.excerpt ? { excerpt: redactSecrets(e.excerpt) } : {}), commit: snap.commit, collectedAt: at, extraction: f.origin === "deterministic" ? `deterministic:${c.id}@${ENGINE_VERSION}` : `${f.origin}:${f.model}@p${PROMPT_VERSION}`, ...(hash ? { contentHash: hash } : {}), ...(url ? { url } : {}) };
    });
    const good = f.status === "scored" && f.score! >= 4;
    return { ...base, status: f.status, score: f.status === "scored" ? f.score! : null, rationale: f.rationale, evidence, confidence: f.status === "scored" ? f.confidence : null, origin: f.origin, model: f.model, recommendation: good || f.status === "not_applicable" ? null : c.recommendation };
  });
  o.signal?.throwIfAborted();
  const criteria = reconcile(raw);
  o.onStage?.("consistency", { done: 1, total: 1 });
  const dimensions = scoreDimensions(m, criteria);
  const result: Assessment = {
    engineVersion: ENGINE_VERSION, methodology: { id: m.id, version: m.version, hash: m.hash, status: m.status }, depth: o.depth,
    repository: snap.facts.fullName, commit: snap.commit, isPrivate: snap.facts.isPrivate, treeFingerprint: snap.fingerprint, classification: cls,
    criteria, dimensions, aggregate: aggregate(m, dimensions, o.depth), recommendations: recommend(m, criteria), impact: impactClaims(criteria, cls), limitations,
    usage: o.budget?.usage ?? { inputTokens: 0, outputTokens: 0, usd: 0, calls: 0, model: null }, createdAt: at,
  };
  o.onStage?.("report", { done: 1, total: 1 });
  return result;
}

async function semanticStage(p: Project, cls: ReturnType<typeof classify>, applicable: Criterion[], findings: Map<string, Finding & { origin: Criterion["method"]; model: string | null }>, o: RunOptions, limitations: Text[]) {
  const criteria = applicable.filter((c) => c.method !== "deterministic");
  const groups = [...Map.groupBy(criteria, (c) => c.agent)];
  if (!o.provider || !o.budget) {
    if (groups.length) limitations.push({ pt: "Avaliação semântica desativada: critérios que dependem dela ficaram sem nota.", en: "Semantic evaluation disabled: criteria that depend on it were left unscored." });
    return;
  }
  const { provider, budget } = o;
  const maxIn = o.tokensInPerAgent ?? 12_000, maxOut = o.tokensOutPerAgent ?? 4000;
  let done = 0;
  const run = async ([agent, list]: [string, Criterion[]]) => {
    let json: unknown = o.checkpoint?.[agent];
    let parsed: Map<string, Finding> | null = null;
    if (json !== undefined) parsed = validateOutput(json, list, p);
    const { system, user } = buildPrompt(p, cls, list, maxIn);
    for (let attempt = 0; !parsed && attempt <= (o.retries ?? 1); attempt++) {
      o.signal?.throwIfAborted();
      const reserved = budget.reserve(maxIn, maxOut);
      if (reserved == null) { limitations.push({ pt: `Limite de custo atingido antes de concluir ${agent}.`, en: `Cost limit reached before finishing ${agent}.` }); break; }
      let settled = false;
      const timeout = AbortSignal.timeout(o.callTimeoutMs ?? 90_000);
      try {
        const res = await provider.complete({ system, user, schema: outputSchema, maxOutputTokens: maxOut, signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout });
        budget.settle(reserved, res); settled = true;
        parsed = validateOutput(res.json, list, p);
        o.onCheckpoint?.(agent, res.json);
      } catch (e) {
        // Falha sem resposta conhecida assume o pior caso; erro do provedor registra só o que ele informou ter cobrado.
        if (!settled) budget.settle(reserved, e instanceof ProviderError ? e.used ?? { json: null, inputTokens: 0, outputTokens: 0 } : undefined);
        o.signal?.throwIfAborted();
        const retryable = !(e instanceof ProviderError) || e.retryable;
        if (!retryable || attempt >= (o.retries ?? 1)) { limitations.push({ pt: `A avaliação semântica de ${agent} não foi concluída.`, en: `The semantic evaluation by ${agent} did not complete.` }); break; }
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      }
    }
    for (const c of list) {
      const sem = parsed?.get(c.id);
      if (c.method === "semantic") { if (sem) findings.set(c.id, { ...sem, origin: "semantic", model: provider.model }); continue; }
      const { usedSemantic, ...merged } = mergeHybrid(findings.get(c.id)!, sem);
      if (usedSemantic) findings.set(c.id, { ...merged, origin: "hybrid", model: provider.model });
    }
    o.onStage?.("semantic", { done: ++done, total: groups.length });
  };
  const queue = [...groups];
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? 3, queue.length) }, async () => { for (let g; (g = queue.shift()); ) await run(g); }));
}

const README = new Set(["D1", "D6", "E1", "E2", "E3", "E4", "F4", "F5", "H1", "H2"]);
const SAMPLED = new Set(["A1", "A4", "A5", "B5", "C1", "C4", "C5", "F1", "F3", "G4"]);
const NEEDS_MODEL: Text = { pt: "Este critério depende de avaliação semântica, que não foi executada.", en: "This criterion depends on semantic evaluation, which was not run." };
const NOT_APPLICABLE: Partial<Record<Criterion["requires"], Text>> = {
  source: { pt: "O projeto não contém código-fonte próprio.", en: "The project has no own source code." },
  substantial: { pt: "Projeto pequeno: exigir este registro seria desproporcional.", en: "Small project: requiring this record would be disproportionate." },
  collaborative: { pt: "Projeto individual: não é penalizado por isso.", en: "Solo project: not penalized for it." },
  service: { pt: "O projeto não é um serviço.", en: "The project is not a service." }, ui: { pt: "O projeto não tem interface visual.", en: "The project has no visual interface." },
  ai: { pt: "O projeto não usa modelos de IA em execução.", en: "The project does not use AI models at runtime." }, ci: { pt: "Sem automação a avaliar.", en: "No automation to assess." },
  user_data: { pt: "Nenhum armazenamento de dados de usuários identificado.", en: "No user data storage identified." }, dependencies: { pt: "Sem dependências externas declaradas.", en: "No declared external dependencies." },
  public: { pt: "Repositório privado.", en: "Private repository." }, runnable: { pt: "O projeto não é implantado como aplicação.", en: "The project is not deployed as an application." },
};
