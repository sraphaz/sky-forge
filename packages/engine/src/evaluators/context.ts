import { detectLicense, SAMPLE_PATH, type Project } from "../project.ts";
import { ADR } from "./technical.ts";
import { T, absence, fileEv, hits, insufficient, scored, type Evaluator } from "./support.ts";
import type { EvidenceDraft } from "../types.ts";

const readmeGrep = (p: Project, re: RegExp, n = 1) => (p.readme ? p.grep([p.readme], re, n) : []);
const INSTALL = /(instala|install|getting started|quick ?start|início rápido|começando|setup|como rodar|como executar|running)/i;
const USAGE = /(uso\b|usage|exemplo|example|como usar|how to use|comandos|commands|funcionalidades|features)/i;
const readmeHead = (p: Project, re: RegExp, n = 1) => (p.readme ? p.headings([p.readme], re, n) : []);
const NEG = /^(?!.*\b(não há|sem|no|none|n\/a|tbd|todo)\b)/i;

/** Primeiro parágrafo de prosa do README: é onde o propósito deveria estar. */
export function leadParagraph(p: Project): { text: string; line: number } | null {
  if (!p.readme) return null;
  const lines = p.snap.lines(p.readme.path);
  let fence = false;
  for (let i = 0; i < Math.min(lines.length, 120); i++) {
    const l = lines[i]!.trim();
    if (l.startsWith("```")) { fence = !fence; continue; }
    if (fence || !l || /^([#<|!\[>=-]|\*\s|\d+\.|:::)/.test(l)) { if (!(l.startsWith(">") || /^\[[^\]]+\]\([^)]+\)\s+\w/.test(l))) continue; }
    const text = l.replace(/^>\s*/, "").replace(/[*_`]/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").trim();
    if (text.split(/\s+/).length >= 6) {
      let full = text;
      for (let j = i + 1; j < lines.length && lines[j]!.trim() && !/^[#`<|-]/.test(lines[j]!.trim()) && full.length < 600; j++) full += " " + lines[j]!.trim().replace(/[*_`]/g, "");
      return { text: full.slice(0, 600), line: i + 1 };
    }
  }
  return null;
}

export const D1: Evaluator = ({ p }) => {
  if (!p.readme?.text) return scored(0, T("Sem README.", "No README."), [absence("README na raiz", "README at the root")]);
  const lead = leadParagraph(p), install = readmeHead(p, INSTALL), usage = readmeHead(p, USAGE), code = readmeGrep(p, /^```/);
  const deeper = readmeGrep(p, /\]\((\.\/)?(docs\/|[\w./-]+\.md)/);
  const how = install.length || code.length;
  const score = lead && how && (usage.length || code.length) ? (install.length && deeper.length ? 4 : 3) : lead && (how || usage.length) ? 2 : 1;
  return scored(score, T(`README com${lead ? "" : " pouca"} descrição, ${how ? "" : "sem "}instruções e ${usage.length ? "" : "sem "}seção de uso.`, `README with ${lead ? "" : "little "}description, ${how ? "" : "no "}instructions and ${usage.length ? "a" : "no"} usage section.`),
    [fileEv(p.readme.path, lead?.line, lead?.text.slice(0, 200), "readme"), ...hits([...install, ...usage, ...deeper], "readme")]);
};
export const D2: Evaluator = ({ p }) => {
  const lic = detectLicense(p);
  const notice = p.snap.find(/^(NOTICE|ATTRIBUTIONS?|THIRD[-_]PARTY[^/]*)(\.(md|txt))?$/i);
  if (lic.spdx) return scored(notice.length ? 4 : 3, T(`Licença ${lic.spdx}${notice.length ? " e arquivo de atribuições" : ""}.`, `${lic.spdx} license${notice.length ? " and attribution file" : ""}.`), [lic.path ? fileEv(lic.path) : { type: "repository", note: T("licença informada pelo GitHub", "license reported by GitHub") }, ...notice.map((f) => fileEv(f.path))]);
  if (lic.path) return scored(2, T("Há arquivo de licença, não reconhecido como licença padrão.", "There is a license file, not recognized as a standard license."), [fileEv(lic.path)]);
  const m = readmeGrep(p, /licen[çcs][ae]/i);
  return m.length ? scored(1, T("Licença só mencionada no README.", "License only mentioned in the README."), hits(m, "readme")) : scored(0, T("Sem licença: por padrão, todos os direitos são reservados.", "No license: all rights are reserved by default."), [absence("arquivo de licença", "license file")]);
};
export const D3: Evaluator = ({ p }) => {
  const guide = p.snap.find(/(^|\/)CONTRIBUTING(\.md)?$/i), tpl = p.snap.find(/^\.github\/(ISSUE_TEMPLATE\/|PULL_REQUEST_TEMPLATE|pull_request_template)/i), owners = p.snap.find(/(^|\/)(CODEOWNERS|MAINTAINERS(\.md)?|GOVERNANCE\.md)$/);
  const mention = readmeGrep(p, /contribu/i);
  const score = guide.length ? (tpl.length ? (owners.length ? 4 : 3) : owners.length ? 3 : 2) : mention.length || tpl.length ? 1 : 0;
  return scored(score, T(`Guia: ${guide.length ? "sim" : "não"}; modelos: ${tpl.length ? "sim" : "não"}; responsáveis: ${owners.length ? "sim" : "não"}.`, `Guide: ${guide.length ? "yes" : "no"}; templates: ${tpl.length ? "yes" : "no"}; owners: ${owners.length ? "yes" : "no"}.`),
    score ? [...guide, ...tpl.slice(0, 2), ...owners].map((f) => fileEv(f.path)).concat(guide.length ? [] : hits(mention, "readme")) : [absence("guia de contribuição, modelos e responsáveis", "contribution guide, templates and owners")]);
};
export const D4: Evaluator = ({ p }) => {
  const log = p.snap.find(/(^|\/)(CHANGELOG|HISTORY|RELEASES)(\.md)?$/i)[0];
  const entries = log ? p.grep([log], /^#{1,3}\s*\[?v?\d+\.\d+|^#{1,3}\s*\[?\d{4}-\d{2}-\d{2}/i).length : 0;
  const rel = p.snap.facts.history?.releases;
  const r = rel?.length ?? 0;
  if (!log && rel === undefined) return insufficient(T("Sem changelog no repositório; as releases não foram consultadas.", "No changelog in the repository; releases were not queried."));
  const score = entries >= 3 && r >= 3 ? 4 : entries >= 3 || r >= 3 ? 3 : log && entries >= 1 || r >= 1 ? 2 : log ? 1 : 0;
  return scored(score, T(`${entries} versões no changelog; ${rel ? `${r} releases` : "releases não consultadas"}.`, `${entries} changelog versions; ${rel ? `${r} releases` : "releases not queried"}.`),
    score ? [...(log ? [fileEv(log.path)] : []), ...(rel ?? []).slice(0, 3).map((x): EvidenceDraft => ({ type: "release", url: x.url, note: T(x.tag, x.tag) }))] : [absence("changelog ou releases", "changelog or releases")]);
};
export const D5: Evaluator = ({ p }) => {
  const h = p.snap.facts.history;
  if (!h?.issues || !h.pulls) return insufficient(T("Histórico de issues e pull requests não consultado.", "Issue and pull request history not queried."));
  const total = h.issues.open + h.issues.closed + h.pulls.open + h.pulls.merged + h.pulls.closedUnmerged;
  if (total < 5) return insufficient(T(`Só ${total} itens: pouco para avaliar gestão.`, `Only ${total} items: too few to assess management.`));
  const done = (h.issues.closed + h.pulls.merged + h.pulls.closedUnmerged) / total;
  return scored(done >= 0.85 ? 4 : done >= 0.6 ? 3 : done >= 0.35 ? 2 : done > 0.1 ? 1 : 0, T(`${Math.round(done * 100)}% de ${total} itens concluídos.`, `${Math.round(done * 100)}% of ${total} items closed.`), [{ type: "issue", url: h.issues.url }, { type: "pull_request", url: h.pulls.url }], "medium");
};
export const D6: Evaluator = ({ p, now }) => {
  const { pushedAt, archived } = p.snap.facts;
  const status = readmeGrep(p, /\b(arquivado|archived|em manutenção|maintenance mode|unmaintained|projeto ativo|actively maintained|est[áa]vel e conclu[íi]do)\b|^#+\s.*(status|estado)/i);
  const roadmap = p.snap.find(/(^|\/)ROADMAP(\.md)?$/i);
  if (!pushedAt) return insufficient(T("Data da última atividade desconhecida.", "Date of last activity unknown."));
  const days = Math.floor((now.getTime() - Date.parse(pushedAt)) / 86_400_000);
  // Declarar que terminou é continuidade responsável: vale tanto quanto estar ativo.
  const score = archived || (status.length && days > 180) ? 4 : days <= 180 ? (roadmap.length || status.length ? 4 : 3) : days <= 365 ? 2 : days <= 730 ? 1 : 0;
  return scored(score, T(`Última atividade há ${days} dias${archived ? "; arquivado de forma declarada" : ""}${roadmap.length ? "; direção publicada" : ""}.`, `Last activity ${days} days ago${archived ? "; explicitly archived" : ""}${roadmap.length ? "; direction published" : ""}.`),
    [{ type: "repository", note: T(`último envio em ${pushedAt.slice(0, 10)}`, `last push on ${pushedAt.slice(0, 10)}`) }, ...roadmap.slice(0, 1).map((f) => fileEv(f.path)), ...hits(status, "readme")]);
};

export const E1: Evaluator = ({ p }) => {
  const lead = leadParagraph(p);
  const desc = p.snap.facts.description?.trim();
  if (!lead && !desc) return scored(0, T("Nem README nem descrição dizem para que o projeto serve.", "Neither README nor description says what the project is for."), [absence("descrição do propósito", "statement of purpose")]);
  const why = readmeHead(p, /(prop[óo]sito|purpose|por qu[êe]|why|motiva|vis[ãa]o|about|sobre|o que é|what is|objetivo|goals?)/i);
  const words = (lead?.text ?? desc ?? "").split(/\s+/).length;
  const score = lead && why.length && words >= 12 ? 3 : words >= 12 ? 2 : 1;
  return scored(score, T(`Propósito ${score === 3 ? "explicado em seção própria" : score === 2 ? "apresentado de forma breve" : "pouco explicado"}. É a intenção declarada, não o efeito obtido.`, `Purpose ${score === 3 ? "explained in its own section" : score === 2 ? "briefly presented" : "barely explained"}. This is declared intent, not achieved effect.`),
    [...(lead ? [fileEv(p.readme!.path, lead.line, lead.text.slice(0, 240), "readme")] : [{ type: "repository" as const, excerpt: desc!, note: T("descrição no GitHub", "GitHub description") }]), ...hits(why, "readme")], "medium");
};
export const E2: Evaluator = ({ p }) => {
  const docs = [p.readme, ...p.docs.filter((d) => /(^|[/_-])(purpose|proposito|vision|visao|about|sobre|manifest\w*|PRD|brief)[^/]*$/i.test(d.path) && !/archive|arquivo_?morto/i.test(d.path) && !SAMPLE_PATH.test(d.path.replace(/^docs\//, "")))].filter((d): d is NonNullable<typeof d> => !!d).slice(0, 8);
  const problem = p.grep(docs, /\bproblema(s)? (que|de|do|da|atual)|\b(the|this|a) problem\b|\bproblem (is|we|it)|\bdor(es)? (que|dos|das)|\bdificuldade|\bstruggle|^#+\s.*(problem|desafio|challenge)/i, 2);
  const people = p.grep(docs, /\b(para|ajuda|help(s|ing)?|for|built for|feito para|voltad[oa] (a|para)|destinad[oa] (a|para)) (as |os |the |a |o )?(\w+ ){0,2}(pessoas|moradores|comunidades?|fam[íi]lias|estudantes|professor\w*|agricultor\w*|desenvolvedor\w*|equipes?|times?|empresas|advogad\w*|pacientes|usu[áa]rios|people|communit\w+|famil\w+|students?|teachers?|developers?|teams?|farmers?|patients?|residents|users)\b|^#+\s.*(p[úu]blico[- ]alvo|audience|personas|para quem|who (is|it))/i, 2);
  if (!problem.length && !people.length) return insufficient(T("Problema e público não aparecem de forma reconhecível na documentação.", "Problem and audience do not appear recognizably in the docs."), p.readme ? [fileEv(p.readme.path, undefined, undefined, "readme")] : []);
  return scored(problem.length && people.length ? 3 : 2, T(`${problem.length ? "Problema declarado" : "Problema não explicitado"}; ${people.length ? "público declarado" : "público não explicitado"}.`, `${problem.length ? "Problem declared" : "Problem not explicit"}; ${people.length ? "audience declared" : "audience not explicit"}.`), hits([...problem, ...people], "readme"), "low");
};
/** Confere o que a documentação promete contra o que existe na árvore: caminhos, scripts e volume de código. */
export const E3: Evaluator = ({ p, cls }) => {
  if (!p.readme?.text) return insufficient(T("Sem README, não há declaração a confrontar com o código.", "Without a README there is no statement to check against the code."));
  const text = p.readme.text;
  const base = p.readme.path.includes("/") ? p.readme.path.replace(/[^/]+$/, "") : "";
  const refs = [...text.matchAll(/\]\((?!https?:|#|mailto:)([^)\s#?]+)/g)].map((m) => decodeSafe(m[1]!).replace(/^\.\//, "")).filter((r) => !r.startsWith("../"));
  const scripts = [...text.matchAll(/\b(?:npm run|pnpm|yarn) ([a-z][\w:-]+)/g)].map((m) => m[1]!).filter((s) => !/^(install|add|dlx|exec|dev|create|run|i|global|remove|init)$/.test(s));
  const pkgs = p.snap.find(/(^|\/)package\.json$/).map((f) => f.text ?? "").join("\n");
  const exists = (r: string) => { const q = (base + r).replace(/\/$/, ""); return p.snap.files.has(q) || [...p.snap.files.keys()].some((k) => k.startsWith(q + "/")); };
  const checks = [...new Set(refs)].map((r) => ({ what: r, ok: exists(r) })).concat([...new Set(scripts)].map((s) => ({ what: `script ${s}`, ok: pkgs.includes(`"${s}"`) })));
  const missing = checks.filter((c) => !c.ok);
  const words = text.split(/\s+/).length;
  const claimsSoftware = /\b(app|aplicativo|plataforma|platform|sistema|system|api|sdk|library|biblioteca|framework|cli|engine|motor)\b/i.test(text.slice(0, 3000));
  const where = (w: string) => p.snap.lines(p.readme!.path).findIndex((l) => l.includes(w.replace(/^script /, ""))) + 1;
  if (claimsSoftware && p.source.length === 0) return scored(0, T("A documentação descreve um software, mas não há código-fonte correspondente.", "The docs describe software, but there is no corresponding source code."), [fileEv(p.readme.path, leadParagraph(p)?.line, undefined, "readme"), absence("código-fonte", "source code")]);
  if (claimsSoftware && words > 400 && cls.sourceBytes < 3000) return scored(1, T(`Documentação de ${words} palavras para ${cls.sourceFiles} arquivo(s) e ${(cls.sourceBytes / 1024).toFixed(1)} KB de código.`, `${words}-word documentation for ${cls.sourceFiles} file(s) and ${(cls.sourceBytes / 1024).toFixed(1)} KB of code.`), [fileEv(p.readme.path, undefined, undefined, "readme"), ...p.source.slice(0, 3).map((f) => fileEv(f.path))], "medium");
  if (!checks.length) return p.source.length ? scored(2, T("Há implementação, mas a documentação não aponta para partes verificáveis dela.", "There is an implementation, but the docs do not point to verifiable parts of it."), [fileEv(p.readme.path, undefined, undefined, "readme"), ...p.source.slice(0, 2).map((f) => fileEv(f.path))], "low")
    : insufficient(T("Conteúdo sem declaração verificável automaticamente.", "Content with no automatically verifiable statement."));
  const share = missing.length / checks.length;
  return scored(share === 0 ? 3 : share < 0.2 ? 2 : share < 0.5 ? 2 : 1, T(`${checks.length - missing.length} de ${checks.length} caminhos e comandos citados no README existem no repositório.`, `${checks.length - missing.length} of ${checks.length} paths and commands cited in the README exist in the repository.`),
    (missing.length ? missing : checks).slice(0, 5).map((c) => ({ ...fileEv(p.readme!.path, where(c.what) || undefined, undefined, "readme"), note: T(`${c.ok ? "existe" : "não encontrado"}: ${c.what}`, `${c.ok ? "exists" : "not found"}: ${c.what}`) })), "medium");
};
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
export const E4: Evaluator = ({ p }) => {
  const groups = [
    p.headings(p.docs, /(alternativ|compara|comparison|why not|por que não)/i, 2),
    p.headings(p.docs, /(limita[çct]|limitations?|non-?goals|n[ãa]o[- ]objetivos|fora de escopo|out of scope|known issues)/i, 2),
    p.headings(p.docs, /(risco|risks?|consequ[êe]nc|unintended|efeitos indesejados|ethic|[ée]tic|threat|misuse|uso indevido)/i, 2),
  ];
  const n = groups.filter((g) => g.length).length;
  if (!n) return insufficient(T("Alternativas, limites e consequências não aparecem em seções próprias.", "Alternatives, limits and consequences do not appear in their own sections."));
  return scored(n === 3 ? 3 : n === 2 ? 3 : 2, T(`Documentados: ${[groups[0]!.length && "alternativas", groups[1]!.length && "limites", groups[2]!.length && "riscos ou consequências"].filter(Boolean).join(", ")}.`, `Documented: ${[groups[0]!.length && "alternatives", groups[1]!.length && "limits", groups[2]!.length && "risks or consequences"].filter(Boolean).join(", ")}.`), groups.flatMap((g) => hits(g)), "medium");
};

export const F1: Evaluator = ({ p }) => {
  const exp = p.grep(p.source, /export[A-Z_]\w*(data|dados|csv|json|user|account)|export_(data|user)|\/export\b|exportar|text\/csv|data[-_]?portability/i, 2);
  const del = p.grep(p.source, /delete[A-Z_]?(account|user|my)|(excluir|apagar)[A-Z_ ]?(conta|dados)|erase[A-Z_]?(user|data)|DeleteAccount/i, 2);
  const doc = p.grep(p.docs, /portabilidade|data portability|exportar (seus|os) dados|export your data|LGPD|GDPR/i, 1);
  if (!exp.length && !del.length) return insufficient(T("Nenhum mecanismo de exportação ou exclusão reconhecido; pode existir fora dos padrões procurados.", "No recognized export or deletion mechanism; it may exist outside the searched patterns."), hits(doc));
  return scored(exp.length && del.length ? 3 : 2, T(`Exportação: ${exp.length ? "sim" : "não reconhecida"}; exclusão: ${del.length ? "sim" : "não reconhecida"}.`, `Export: ${exp.length ? "yes" : "not recognized"}; deletion: ${del.length ? "yes" : "not recognized"}.`), [...hits(exp), ...hits(del), ...hits(doc)], "low");
};
const VENDORS: [string, RegExp][] = [["AWS", /^(aws-sdk|@aws-sdk\/|boto3|AWSSDK)/i], ["Firebase", /^(firebase|cloud_firestore|@firebase\/|google-cloud-firestore)/i], ["Google Cloud", /^@?google-cloud/i], ["Azure", /^(@azure\/|azure-|Azure\.)/i],
  ["Vercel", /^@vercel\//i], ["Stripe", /^@?stripe/i], ["Twilio", /^twilio/i], ["Auth0", /auth0/i], ["Clerk", /^@clerk\//i], ["OpenAI", /^openai|Azure\.AI\.OpenAI/i], ["Anthropic", /anthropic/i], ["Pinecone", /pinecone/i], ["Algolia", /algolia/i], ["Datadog", /datadog|dd-trace/i], ["SendGrid", /sendgrid/i], ["Mapbox", /mapbox/i], ["Google Maps", /google_maps|@googlemaps/i]];
export const F2: Evaluator = ({ p }) => {
  const found = VENDORS.filter(([, re]) => p.deps.runtime.some((d) => re.test(d))).map(([n]) => n);
  const n = found.length;
  return scored(n === 0 ? 4 : n === 1 ? 3 : n === 2 ? 2 : n <= 4 ? 1 : 0, T(n ? `Serviços proprietários nas dependências: ${found.join(", ")}.` : `Nenhum serviço proprietário conhecido entre ${p.deps.runtime.length} dependências.`, n ? `Proprietary services in dependencies: ${found.join(", ")}.` : `No known proprietary service among ${p.deps.runtime.length} dependencies.`), p.deps.manifests.slice(0, 4).map((m) => fileEv(m)), "medium");
};
export const F3: Evaluator = ({ p }) => {
  const dart = p.source.filter((f) => f.path.endsWith(".dart"));
  const ui = [...p.html, ...p.snap.find(/\.(css|scss)$/).filter((f) => f.text != null), ...dart];
  const signs = [
    p.grep(ui, /<html[^>]*\blang=|Locale\(|supportedLocales/, 1), p.grep(ui, /\balt=|semanticLabel/, 1), p.grep(ui, /aria-(label|live|describedby|current|expanded)|Semantics\(|role=/, 1),
    p.grep(ui, /<label\b|labelText|htmlFor=/, 1), p.grep(ui, /:focus-visible|FocusNode|skip-link/, 1), p.grep(ui, /prefers-reduced-motion|disableAnimations/, 1),
  ];
  const auto = [...p.grep([...p.tests, ...p.workflows, ...p.snap.find(/(^|\/)package\.json$/)], /\baxe\b|@axe-core|pa11y|lighthouse|jsx-a11y|meetsGuideline/i, 1)];
  const n = signs.filter((s) => s.length).length;
  const score = n >= 4 ? (auto.length ? 4 : 3) : n;
  return scored(score, T(`${n} de 6 práticas presentes na interface${auto.length ? ", com verificação automática" : ""}. Não substitui teste com pessoas usuárias.`, `${n} of 6 practices present in the interface${auto.length ? ", with automated checks" : ""}. Does not replace testing with users.`), n ? [...signs.flatMap((s) => hits(s)), ...hits(auto)] : [absence("idioma, texto alternativo, ARIA, rótulos, foco e movimento reduzido", "language, alt text, ARIA, labels, focus and reduced motion")], "medium");
};
export const F4: Evaluator = ({ p }) => {
  const install = readmeHead(p, INSTALL), cmd = readmeGrep(p, /^\s*(\$ )?(npm|pnpm|yarn|pip|docker|git clone|cargo|go |dotnet|flutter|make|\.\/|uv |brew)\b/);
  const example = p.snap.find(/^(examples?|samples?|demo)\//i), env = p.snap.find(/(^|\/)(Dockerfile|docker-compose[^/]*\.ya?ml|compose\.ya?ml|devcontainer\.json|flake\.nix)$/);
  const score = cmd.length ? (example.length ? (env.length ? 4 : 3) : env.length ? 3 : 2) : install.length || example.length ? 1 : 0;
  return scored(score, T(`${cmd.length ? "Comandos de início" : "Sem comandos de início"}, ${example.length ? "com" : "sem"} exemplos, ${env.length ? "com" : "sem"} ambiente reproduzível.`, `${cmd.length ? "Getting-started commands" : "No getting-started commands"}, ${example.length ? "with" : "no"} examples, ${env.length ? "with" : "no"} reproducible environment.`), score ? [...hits([...install, ...cmd], "readme"), ...example.slice(0, 1).map((f) => fileEv(f.path)), ...env.slice(0, 1).map((f) => fileEv(f.path))] : [absence("instruções de início, exemplos ou contêiner", "getting-started steps, examples or container")]);
};
export const F5: Evaluator = ({ p, cls }) => {
  const guide = p.snap.find(/(^|\/)(CONTRIBUTING|DEVELOPMENT|HACKING|AGENTS)(\.md)?$/i), arch = p.snap.find(/(^|\/)(architecture|arquitetura)[^/]*(\.md|\/[^/]+\.md)$/i).concat(p.snap.find(ADR));
  const parts: [boolean, string, string, string | undefined][] = [
    [cls.traits.includes("open_license"), "licença aberta", "open license", detectLicense(p).path ?? undefined], [guide.length > 0, "guia de desenvolvimento", "development guide", guide[0]?.path],
    [p.tests.length > 0, "testes", "tests", p.tests[0]?.path], [arch.length > 0, "arquitetura documentada", "documented architecture", arch[0]?.path]];
  const n = parts.filter((x) => x[0]).length;
  return scored(n, T(`Condições atendidas: ${parts.filter((x) => x[0]).map((x) => x[1]).join(", ") || "nenhuma"}.`, `Conditions met: ${parts.filter((x) => x[0]).map((x) => x[2]).join(", ") || "none"}.`), n ? parts.filter((x) => x[0] && x[3]).map((x) => fileEv(x[3]!)) : [absence("licença aberta, guia, testes e arquitetura", "open license, guide, tests and architecture")]);
};

export const G1: Evaluator = ({ p }) => {
  const n = p.deps.runtime.length, room = Math.floor(p.source.length / 40), x = Math.max(0, n - room);
  return scored(x <= 10 ? 4 : x <= 20 ? 3 : x <= 40 ? 2 : x <= 80 ? 1 : 0, T(`${n} dependências diretas de execução para ${p.source.length} arquivos de código.`, `${n} direct runtime dependencies for ${p.source.length} source files.`), p.deps.manifests.slice(0, 4).map((m) => fileEv(m)));
};
export const G2: Evaluator = ({ p }) => {
  const cache = p.grep(p.workflows, /actions\/cache|cache:\s*\S|cache-from/i, 1), paths = p.grep(p.workflows, /^\s+paths(-ignore)?:/, 1), cancel = p.grep(p.workflows, /cancel-in-progress:\s*true/, 1);
  const often = p.grep(p.workflows, /cron:\s*["']?\*(\/[1-9])? /, 1);
  const n = [cache, paths, cancel].filter((x) => x.length).length;
  return scored(often.length ? 0 : n + 1, T(`Cache: ${cache.length ? "sim" : "não"}; filtro de caminhos: ${paths.length ? "sim" : "não"}; cancelamento: ${cancel.length ? "sim" : "não"}.`, `Cache: ${cache.length ? "yes" : "no"}; path filters: ${paths.length ? "yes" : "no"}; cancellation: ${cancel.length ? "yes" : "no"}.`), hits([...often, ...cache, ...paths, ...cancel], "pipeline").concat(n || often.length ? [] : p.workflows.slice(0, 2).map((f) => fileEv(f.path, undefined, undefined, "pipeline"))));
};
export const G3: Evaluator = ({ p }) => {
  const generated = p.snap.vendored.filter((f) => !/\.(g|freezed)\.dart$|Migrations|\.designer\.cs$/i.test(f.path));
  const big = p.snap.own.filter((f) => f.text == null && f.size > 5 * 1024 * 1024 || /\.(exe|dll|zip|jar|apk|ipa|pyc|class)$/i.test(f.path));
  const n = generated.length + big.length;
  return scored(generated.length > 500 ? 0 : n > 50 ? 1 : n > 5 ? 2 : n > 0 ? 3 : 4, T(`${generated.length} arquivos gerados ou de terceiros e ${big.length} binários grandes ou compilados versionados.`, `${generated.length} generated or third-party files and ${big.length} large or compiled binaries committed.`), n ? [...big, ...generated].slice(0, 5).map((f) => fileEv(f.path)) : [{ type: "repository", note: T(`${p.snap.files.size} arquivos inventariados`, `${p.snap.files.size} files inventoried`) }]);
};
export const G4: Evaluator = ({ p }) => {
  const s = [p.grep(p.source, /max_?tokens|maxOutputTokens|num_predict/i, 1), p.grep(p.source, /cache_control|(response|prompt|llm|semantic)[_-]?cache|cached?(Response|Result|Completion)/i, 1), p.grep(p.source, /\b(env|environ|config|settings|options)\b[\w.[\]"'(]*[._\["'(]\w*model\b|\bmodel\w*\s*[:=]\s*(process\.env|os\.(getenv|environ)|config|settings)\b/i, 1)];
  const n = s.filter((x) => x.length).length;
  return n ? scored(n, T(`${n} de 3 controles: limite de tokens, cache e modelo configurável.`, `${n} of 3 controls: token limit, cache and configurable model.`), s.flatMap((x) => hits(x)), "medium") : insufficient(T("O projeto usa IA, mas os controles de consumo não foram reconhecidos.", "The project uses AI, but consumption controls were not recognized."));
};

const USE = /(quem usa|usado por|used by|adopters|adotantes|users of|case stud|estudo de caso)/i;
export const H1: Evaluator = ({ p }) => {
  const file = p.snap.find(/^(docs\/)?(ADOPTERS|USERS|CASE[-_ ]?STUD\w*)(\.md|\/[^/]+\.md)$/i), section = p.headings(p.docs, USE, 2);
  if (!file.length && !section.length) return insufficient(T("Sem uso documentado. Estrelas e downloads não contam como prova de adoção nem de benefício.", "No documented use. Stars and downloads do not count as proof of adoption or benefit."));
  const named = section.length ? sectionBody(p, section[0]!).filter((l) => NEG.test(l) && /https?:\/\/|\]\(/.test(l)) : [];
  return scored(file.length || named.length ? 2 : 1, T("Uso citado pelo próprio projeto; ainda não confirmado de forma independente.", "Use cited by the project itself; not independently confirmed yet."), [...file.slice(0, 2).map((f) => fileEv(f.path)), ...hits(section)], "low");
};
export const H2: Evaluator = ({ p }) => {
  const section = p.headings(p.docs, /(resultados? (medid|observad|obtid)|measured (results|impact)|impact report|relat[óo]rio de impacto|outcomes? (measured|observed))/i, 2);
  if (!section.length) return insufficient(T("Nenhum resultado medido foi documentado.", "No measured result is documented."));
  const body = section.flatMap((s) => sectionBody(p, s)).join("\n");
  const number = /\d+([.,]\d+)?\s*(%|pessoas|people|horas|hours|kg|litros|R\$|usu[áa]rios|fam[íi]lias|x\b)/i.test(body);
  return scored(number ? 2 : 1, T(number ? "Resultado com número, declarado pelo próprio projeto." : "Resultado citado sem número verificável.", number ? "Result with a number, declared by the project itself." : "Result cited without a verifiable number."), hits(section), "low");
};
export const H3: Evaluator = ({ p }) => {
  const h = p.snap.facts.history;
  if (!h?.issues) return insufficient(T("Participação externa não consultada.", "External participation not queried."));
  const n = new Set([...h.issues.externalAuthors, ...(h.pulls?.externalAuthors ?? [])]).size;
  if (!n) return insufficient(T("Nenhuma participação externa pública. Isso não prova ausência de uso.", "No public external participation. This does not prove lack of use."));
  return scored(n >= 15 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : 1, T(`${n} pessoa(s) externas abriram issues ou pull requests na amostra consultada.`, `${n} external person(s) opened issues or pull requests in the sampled history.`), [{ type: "issue", url: h.issues.url }], "medium");
};
function sectionBody(p: Project, h: { path: string; line: number }): string[] {
  const out: string[] = [];
  const lines = p.snap.lines(h.path);
  for (let i = h.line; i < lines.length && i < h.line + 60 && !/^#+\s/.test(lines[i]!); i++) out.push(lines[i]!);
  return out;
}
