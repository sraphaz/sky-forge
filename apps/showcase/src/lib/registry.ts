import index from "../../../../showcase/registry/index.json";

export type PackageDownloadMeta = {
  available: boolean;
  file: string;
  url_path: string;
  size_bytes: number;
  size_human: string;
  package_completeness?: string;
  overall_readiness?: number;
  exported_at?: string;
  zipped_at?: string;
};

export type ProjectIndexEntry = {
  slug: string;
  title: string;
  excerpt?: string;
  tier?: string;
  sky_score?: number;
  readiness?: number;
  elevation_level?: string;
  tags?: string[];
  preview_file: string;
  agents_file?: string;
  public?: boolean;
  gap_count?: number;
  package_download?: PackageDownloadMeta | null;
};

export type AgentEvent = {
  ts: string;
  agent_id: string;
  action: string;
  outcome: string;
  autonomy_level?: string;
  human_gate?: string | null;
  details?: string;
};

export type AgentsView = {
  slug: string;
  published_at?: string;
  journey_phase?: string;
  metrics?: {
    total_events?: number;
    last_agent?: string;
    last_action?: string;
    last_outcome?: string;
  };
  choreography?: {
    matched_rules?: string[];
    readiness?: number;
    operational?: {
      id: string;
      type?: string;
      max_autonomy?: string;
      skills?: string[];
      requires_gate?: string[];
    }[];
    domain_consults?: string[];
    skills?: string[];
    gates_required?: string[];
    co_activation?: {
      primary: string;
      consult?: string[];
      on_phase?: string[];
      party?: string;
      route_after?: string;
    }[];
    party_mode?: {
      policy?: string;
      sessions?: {
        id: string;
        label?: string;
        host?: string;
        primary?: string;
        consult?: string[];
        on_phase?: string[];
      }[];
      active?: {
        id: string;
        label?: string;
        host?: string;
        primary?: string;
        consult?: string[];
        on_phase?: string[];
      } | null;
    };
  };
  gates?: { id: string; approved: boolean }[];
  autonomy_levels?: { id: string; rank: number; label: string }[];
  events?: AgentEvent[];
  event_counts?: { ok: number; blocked: number; other: number };
};

export type ProjectVision = {
  problem?: string;
  motivation?: string;
  value_proposition?: string;
  primary_users?: string[];
  mvp_scope?: string;
  out_of_scope?: string[];
  reference_tenant?: string;
};

export type FunctionalRequirement = {
  id: string;
  title: string;
  description?: string;
  epic?: string;
  priority?: string;
  mvp?: boolean;
  ai_suggested?: boolean;
  user_confirmed?: boolean | null;
};

export type GapPreviewItem = {
  id: string;
  label: string;
  kind: "maturity" | "ai_suggested" | "pipeline" | "unconfirmed";
  dimension?: string;
  detail?: string;
};

export type ProjectGapsPreview = {
  total_count: number;
  next_action?: string;
  top: GapPreviewItem[];
  dimension_gaps?: Record<string, string[]>;
  ai_suggested_rfs?: {
    id: string;
    title: string;
    description?: string;
    status?: "pending" | "accepted" | "rejected";
    effect?: string;
  }[];
  gap_suggestions?: {
    dimension: string;
    gap: string;
    gap_effect?: string;
    items: { text: string; effect?: string; recommended?: boolean }[];
  }[];
};

export type RequirementEpic = {
  id: string;
  title: string;
  status?: string;
};

export type CloudDesignEntry = {
  id: string;
  filename?: string;
  label: string;
  type?: string;
  available?: boolean;
  content?: string;
  content_html?: string;
};

export type PackageArtifact = {
  id: string;
  label: string;
  type: string;
  stage: string;
  path: string;
  description?: string;
  summary?: string;
  available?: boolean;
  content?: string;
  content_format?: "markdown" | "html";
  content_html?: string;
  children?: CloudDesignEntry[];
};

export type NonFunctionalRequirement = {
  id: string;
  category?: string;
  statement?: string;
};

export type IntegrationChoice = {
  id: string;
  type?: string;
  provider?: string;
  required?: boolean;
  reason?: string;
};

export type MarketCompetitor = {
  name: string;
  type?: string;
  url?: string;
};

export type MarketVerdict = {
  axis: string;
  verdict: string;
};

export type MarketBenchmark = {
  mpi?: number;
  confidence?: string;
  band?: number;
  competitors?: MarketCompetitor[];
  verdicts?: MarketVerdict[];
};

export type ProjectPreview = ProjectIndexEntry & {
  gaps?: ProjectGapsPreview;
  dimension_gaps?: Record<string, string[]>;
  vision?: ProjectVision;
  requirements?: {
    functional?: FunctionalRequirement[];
    non_functional?: NonFunctionalRequirement[];
    epics?: RequirementEpic[];
  };
  architecture?: {
    integrations?: IntegrationChoice[];
    ux?: {
      principles?: string[];
      key_screens?: { id: string; title: string }[];
    };
  };
  indices?: Record<string, number>;
  indices_meta?: Record<string, { evidence_count?: number; confidence?: string }>;
  market?: MarketBenchmark;
  spec_version?: string;
  score_kind?: string;
  dimensions?: Record<string, number>;
  phases?: { id: string; title: string; status: string }[];
  pipeline?: { stage: string; approved: boolean }[];
  artifacts?: PackageArtifact[];
  package_download?: PackageDownloadMeta | null;
  published_at?: string;
};

export function loadIndex(): { version: string; projects: ProjectIndexEntry[] } {
  return index as { version: string; projects: ProjectIndexEntry[] };
}

const previewModules = import.meta.glob("../../../../showcase/registry/*.preview.json", {
  eager: true,
  import: "default",
}) as Record<string, ProjectPreview>;

export async function loadPreview(slug: string): Promise<ProjectPreview | null> {
  const entry = loadIndex().projects.find((p) => p.slug === slug);
  if (!entry) return null;
  const key = `../../../../showcase/registry/${entry.preview_file}`;
  return previewModules[key] ?? null;
}

/** O exemplo das páginas do site. Só existe enquanto o projeto estiver público. */
export async function loadExample(): Promise<ProjectPreview | null> {
  const entry = loadIndex().projects.find((p) => p.slug === "iautos");
  return entry && entry.public !== false ? loadPreview(entry.slug) : null;
}

export function formatPercent(value: number | undefined): string {
  if (value == null) return "—";
  return `${Math.round(value * 100)}%`;
}

const dimensionLabels: Record<string, string> = {
  business: "Negócio",
  product: "Produto",
  ux_design: "Experiência",
  technical: "Tecnologia",
  sustainability: "Operação",
  elevation: "Propósito",
};

export function dimensionLabel(key: string): string {
  return dimensionLabels[key] ?? key;
}

const indexLabels: Record<string, string> = {
  SPI: "Prosperidade",
  HCE: "Consciência",
  GAP: "Desafios globais",
  CWB: "Bem-estar coletivo",
  UXD: "Experiência digna",
  MPI: "Diferenciação",
};

export function indexLabel(key: string): string {
  return indexLabels[key] ?? key;
}

const verdictLabels: Record<string, string> = {
  new: "novo",
  better: "melhor",
  parity: "paridade",
  behind: "atrás",
};

export function verdictLabel(key: string): string {
  return verdictLabels[key] ?? key;
}

export function verdictClass(key: string): string {
  if (key === "new" || key === "better") return "verdict-ahead";
  if (key === "parity") return "verdict-parity";
  return "verdict-behind";
}

const competitorTypeLabels: Record<string, string> = {
  commercial: "comercial",
  open_source: "open-source",
};

export function competitorTypeLabel(key: string | undefined): string | null {
  if (!key) return null;
  return competitorTypeLabels[key] ?? key;
}

const confidenceLabels: Record<string, string> = {
  low: "confiança baixa",
  medium: "confiança média",
  high: "confiança alta",
};

export function confidenceLabel(key: string | undefined): string | null {
  if (!key) return null;
  return confidenceLabels[key] ?? key;
}

const phaseStatusClass: Record<string, string> = {
  next: "phase-next",
  pending: "phase-pending",
  post_mvp: "phase-post",
  done: "phase-done",
};

export function phaseClass(status: string): string {
  return phaseStatusClass[status] ?? "phase-pending";
}

const pipelineLabels: Record<string, string> = {
  market_research: "Pesquisa de mercado",
  sky_elevation: "Propósito",
  ux_review: "Experiência",
  architecture: "Arquitetura",
  roadmap: "Fases",
  prompt_compile: "Instruções para IA",
  cloud_design_export: "Protótipos de tela",
  full_package: "Pacote completo",
};

export function pipelineLabel(stage: string): string {
  return pipelineLabels[stage] ?? stage.replace(/_/g, " ");
}

const stageLabels: Record<string, string> = {
  brief: "Visão da ideia",
  requirements: "Requisitos e fases",
  architecture: "Arquitetura e experiência",
  prompts: "Instruções para IA",
  scaffold: "Início do repositório",
  "cloud-design": "Protótipos de tela",
};

export function stageLabel(stage: string | undefined): string {
  if (!stage) return "—";
  return stageLabels[stage] ?? stage.replace(/-/g, " ");
}

const journeyPhaseLabels: Record<string, string> = {
  arrival: "Chegada",
  shape: "Dar forma à ideia",
  elevate: "Elevar & UX",
  specify: "Especificar",
  deliver: "Entregar pacote",
  showcase: "Apresentar visualmente",
  implement: "Implementar",
};

export function journeyPhaseLabel(phase: string | undefined): string {
  if (!phase) return "—";
  return journeyPhaseLabels[phase] ?? phase.replace(/_/g, " ");
}

const priorityLabels: Record<string, string> = {
  must: "Obrigatório",
  should: "Desejável",
  could: "Opcional",
  wont: "Fora do escopo",
};

export function priorityLabel(priority: string | undefined): string {
  if (!priority) return "—";
  return priorityLabels[priority] ?? priority;
}

export function priorityClass(priority: string | undefined): string {
  if (priority === "must") return "priority-must";
  if (priority === "should") return "priority-should";
  return "priority-other";
}

export function epicTitle(
  epicId: string | undefined,
  epics: RequirementEpic[] | undefined,
): string {
  if (!epicId || epicId === "Geral") return "Transversal";
  const epic = epics?.find((e) => e.id === epicId);
  return epic ? `${epic.id} — ${epic.title}` : epicId;
}

export function groupRequirementsByEpic(
  reqs: FunctionalRequirement[],
  epics?: RequirementEpic[],
): { epicId: string; title: string; status?: string; reqs: FunctionalRequirement[] }[] {
  const epicMap = new Map((epics ?? []).map((e) => [e.id, e]));
  const groups = new Map<string, FunctionalRequirement[]>();

  for (const r of reqs) {
    const key = r.epic ?? "Geral";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const ordered = (epics ?? [])
    .filter((e) => groups.has(e.id))
    .map((e) => ({
      epicId: e.id,
      title: e.title,
      status: e.status,
      reqs: groups.get(e.id)!,
    }));

  const extras = [...groups.entries()]
    .filter(([id]) => !epicMap.has(id))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([epicId, epicReqs]) => ({
      epicId,
      title: epicId === "Geral" ? "Transversal" : epicId,
      status: undefined as string | undefined,
      reqs: epicReqs,
    }));

  return [...ordered, ...extras];
}

const agentsModules = import.meta.glob("../../../../showcase/registry/*.agents.json", {
  eager: true,
  import: "default",
}) as Record<string, AgentsView>;

export async function loadAgentsView(slug: string): Promise<AgentsView | null> {
  const entry = loadIndex().projects.find((p) => p.slug === slug);
  if (!entry?.agents_file) return null;
  const key = `../../../../showcase/registry/${entry.agents_file}`;
  return agentsModules[key] ?? null;
}

export function outcomeClass(outcome: string): string {
  if (outcome === "ok") return "outcome-ok";
  if (outcome === "blocked") return "outcome-blocked";
  return "outcome-other";
}

export function autonomyLabel(id: string): string {
  const labels: Record<string, string> = {
    observe: "Observar",
    consult: "Consultar",
    route: "Encaminhar",
    activate: "Ativar",
    invoke_skill: "Usar uma ferramenta",
    side_effect: "Agir fora do projeto",
    public: "Publicar",
  };
  return labels[id] ?? id;
}

export function gateLabel(id: string): string {
  const labels: Record<string, string> = {
    brief: "Visão da ideia",
    elevation: "Propósito",
    package: "Entrega do plano",
    public_showcase: "Publicação do resumo neste site",
  };
  return labels[id] ?? id;
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}
