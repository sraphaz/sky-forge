import type { Assessment, Text } from "./types.ts";
import type { Snapshot } from "./snapshot.ts";
import { Project } from "./project.ts";
import { leadParagraph } from "./evaluators/context.ts";

/**
 * Do que o projeto trata, até onde o assunto chega e possíveis conexões entre o que o projeto declara e o catálogo neutro de desafios da humanidade
 * (docs/humanity/challenges-catalog.yaml). São sugestões para a pessoa confirmar: não dão nota,
 * não mudam competência e não substituem os Índices Sky, que dependem de conversa com quem cria.
 */
export interface Connection { id: string; terms: string[] }
export type LensId = "SPI" | "HCE" | "GAP" | "CWB" | "UXD";
/** Faixa provável da rubrica Sky. Nunca um número: sem confirmação de quem cria, a rubrica não passa de 40–59. */
export interface Lens { id: LensId; band: "20–39" | "40–59" | null; terms: string[] }
/** Até onde o tema chega: 1 só na apresentação, 2 desenvolvido na documentação, 3 presente no código. */
export interface Subject { id: string; depth: 1 | 2 | 3; terms: string[]; docs: number; code: number }
export interface Purpose { themes: Subject[]; sky: Lens[]; statement: string | null; url: string | null; stage: "none" | "declared" | "potential" | "demonstrated"; audience: boolean; connections: Connection[] }
export const CHALLENGE_NAMES: Record<string, Text> = {
  "CH-CLIMATE": { pt: "Clima e resiliência", en: "Climate and resilience" }, "CH-HEALTH": { pt: "Saúde e bem-estar", en: "Health and wellbeing" },
  "CH-EDUCATION": { pt: "Educação", en: "Education" }, "CH-INEQUALITY": { pt: "Inclusão", en: "Inclusion" }, "CH-LOCAL-ECONOMY": { pt: "Economia local", en: "Local economy" },
  "CH-PEACE": { pt: "Diálogo e convivência", en: "Dialogue and coexistence" }, "CH-BIODIVERSITY": { pt: "Natureza e lugares vivos", en: "Nature and living places" }, "CH-OPEN-KNOWLEDGE": { pt: "Conhecimento aberto", en: "Open knowledge" },
};
// Termos específicos. Palavras genéricas de software (ambiente, comunidade, aberto, saúde do serviço) ficam de fora de propósito.
const TERMS: Record<string, RegExp> = {
  "CH-CLIMATE": /mudan[çc]as? clim[áa]ticas?|climate change|energia renov[áa]vel|renewable energy|desperd[íi]cio de alimentos|food waste|agroecologia|agroecology|eventos extremos|carbon footprint|pegada de carbono/gi,
  "CH-HEALTH": /bem-estar|well-?being|sa[úu]de (mental|p[úu]blica|comunit[áa]ria)|(mental|public|community) health|pacientes?\b|patients?\b|medita[çc][ãa]o|meditation|contemplativ[ao]|contemplative|autocuidado|self-care/gi,
  "CH-EDUCATION": /\balunos?\b|\bstudents?\b|\bescolas?\b|\bschools?\b|professor(es|as)?\b|\bteachers?\b|alfabetiza[çc][ãa]o|literacy|ensinar|material did[áa]tico|transliteration|translitera[çc][ãa]o/gi,
  "CH-INEQUALITY": /baixa renda|low-income|desigualdade|inequality|inclus[ãa]o (social|digital)|(social|digital) inclusion|acesso (p[úu]blico|gratuito)|free public access|pessoas com defici[êe]ncia|people with disabilit|ind[íi]genas?\b|indigenous/gi,
  "CH-LOCAL-ECONOMY": /economia (local|solid[áa]ria)|(local|solidarity) economy|cooperativas?\b|cooperatives?\b|produtores locais|local producers|renda local|autonomia das comunidades|vida local|com[ée]rcio justo|fair trade/gi,
  "CH-PEACE": /conviv[êe]ncia|media[çc][ãa]o de conflitos|conflict mediation|di[áa]logo entre|coes[ãa]o social|social cohesion|participa[çc][ãa]o cidad[ãa]|dossi[êe] cidad[ãa]o|civic participation/gi,
  "CH-BIODIVERSITY": /biodiversidade|biodiversity|\bbiomas?\b|bioac[úu]stic[ao]|bioacoustics?|mata atl[âa]ntica|nascentes?\b|\brios?\b|florestas?\b|forests?\b|ecossistemas? natura(l|is)|territ[óo]rio vivo|wildlife/gi,
  "CH-OPEN-KNOWLEDGE": /soberania (de|dos) dados|data sovereignty|dados abertos|open data|conhecimento aberto|open knowledge|acervo|living library|knowledge repository|biblioteca viva|patrim[ôo]nio cultural|cultural heritage/gi,
};

export const THEME_NAMES: Record<string, Text> = {
  spirituality: { pt: "Espiritualidade e contemplação", en: "Spirituality and contemplation" }, community: { pt: "Território e comunidade", en: "Territory and community" }, nature: { pt: "Natureza e água", en: "Nature and water" },
  culture: { pt: "Cultura e memória", en: "Culture and memory" }, education: { pt: "Educação", en: "Education" }, health: { pt: "Saúde", en: "Health" }, civic: { pt: "Direitos e participação", en: "Rights and participation" },
  sound: { pt: "Som e música", en: "Sound and music" }, agents: { pt: "Inteligência artificial e agentes", en: "Artificial intelligence and agents" }, devtools: { pt: "Ferramentas para quem programa", en: "Developer tools" },
  commerce: { pt: "Comércio e finanças", en: "Commerce and finance" }, data: { pt: "Dados e ciência", en: "Data and science" }, games: { pt: "Jogos", en: "Games" }, design: { pt: "Design e visual", en: "Design and visuals" },
};
const THEME_TERMS: Record<string, RegExp> = {
  spirituality: /espiritual[\wà-ÿ]*|spiritual[\wà-ÿ]*|sagrad[ao]s?|sacred|mantras?|\bchants?\b|ora[çc][õo]es|prayers?|\byoga\b|jyotish|\bvedas?\b|v[ée]dic[ao]?|contemplati[\wà-ÿ]*|contemplaç[\wà-ÿ]*|medita[çc][\wà-ÿ]*|meditat[\wà-ÿ]*|or[áa]culo|\boracle\b|ritual[\wà-ÿ]*|darshan|sadhana/gi,
  community: /territ[óo]ri[\wà-ÿ]*|territor(y|ies)|comunit[áa]ri[\wà-ÿ]*|vizinhan[çc]a|neighbou?rhood|moradores|residents|conviv[êe]ncia|associa[çc][ãa]o de moradores|vida local/gi,
  nature: /nascentes?\b|\brios?\b|\brivers?\b|mata atl[âa]ntica|florestas?\b|forests?\b|\bbiomas?\b|biodiversi[\wà-ÿ]*|bioac[úu]stic[\wà-ÿ]*|bioacoustic[\wà-ÿ]*|ecol[óo]gic[\wà-ÿ]*|ecology|h[íi]dric[\wà-ÿ]*|[áa]gua (pot[áa]vel|livre|p[úu]blica)/gi,
  culture: /patrim[ôo]nio|heritage|ancestra[\wà-ÿ]*|ind[íi]gen[\wà-ÿ]*|indigenous|tradi[çc][õo]es|traditions?|\bacervo\b|folclor[\wà-ÿ]*|living library|museu|museum/gi,
  education: /\baulas?\b|\blessons?\b|\balunos?\b|\bstudents?\b|\bescolas?\b|\bschools?\b|professor[\wà-ÿ]*|teachers?\b|did[áa]tic[\wà-ÿ]*|curricul[\wà-ÿ]*|translitera[\wà-ÿ]*/gi,
  health: /pacientes?\b|patients?\b|cl[íi]nic[ao]s?\b|clinics?\b|sa[úu]de (mental|p[úu]blica|da mulher)|mental health|public health|bem-estar|well-?being|terapia|therapy/gi,
  civic: /cidad[ãa][\wà-ÿ]*|citizens?|direitos?\b|\blegal\b|advoga[\wà-ÿ]*|lawyers?|jur[íi]dic[\wà-ÿ]*|processo judicial|legaltech|transpar[êe]ncia p[úu]blica|pol[íi]ticas p[úu]blicas/gi,
  sound: /\b[áa]udio\b|\bsons?\b|\bsounds?\b|soundscape|m[úu]sic[\wà-ÿ]*|\bmusic\b|harmonia|\bchords?\b|melod[\wà-ÿ]*|gravaç[\wà-ÿ]*|\brecordings?\b/gi,
  agents: /\bagentes?\b|\bagents?\b|\bLLMs?\b|\bprompts?\b|intelig[êe]ncia artificial|artificial intelligence|\bRAG\b|embeddings?|\bharness\b|copilot/gi,
  devtools: /vs ?code|\bCLI\b|\bplugins?\b|extens[ãa]o do|\bextension\b|\bSDK\b|\blinters?\b|scaffold[\wà-ÿ]*|markdown|mermaid|especifica[çc][ãa]o de software|\bframework\b/gi,
  commerce: /pagamentos?\b|payments?\b|checkout|marketplace|e-?commerce|\bloja\b|assinaturas?\b|subscriptions?\b|\btrading\b|invoices?|faturas?/gi,
  data: /dataset[\wà-ÿ]*|conjunto de dados|estat[íi]stic[\wà-ÿ]*|statistic[\wà-ÿ]*|machine learning|notebooks?\b|visualiza[çc][ãa]o de dados|data analysis|cient[íi]fic[\wà-ÿ]*/gi,
  games: /\bjogos?\b|\bgames?\b|\bplayers?\b|gameplay|\bunity\b|godot/gi,
  design: /design system|tipografia|typography|ilustra[çc][\wà-ÿ]*|illustration|geometria|geometry|\bfigma\b|\btemas? visuais?|\bthemes? and presets/gi,
};
const LENS_TERMS: Record<Exclude<LensId, "GAP" | "UXD">, RegExp> = {
  SPI: /prosperidade|prosperity|dignidade|\brenda\b|\bincome\b|gratuit[ao]s?\b|free (of charge|public)|acesso p[úu]blico|public access|autonomia|autonomy|baixo custo|low-cost|economia (local|solid[áa]ria)|local economy|open-source|c[óo]digo aberto|soberania/gi,
  HCE: /reflex[ãa]o|reflection|consci[êe]nci[\wà-ÿ]*|consciousness|aprend[\wà-ÿ]*|learning|educa[çc][\wà-ÿ]*|education|presen[çc]a|contempl[\wà-ÿ]*|medita[\wà-ÿ]*|fontes citadas|source-grounded|source fidelity|transpar[êe]ncia|transparency/gi,
  CWB: /comunidades?\b|communit(y|ies)|comunit[áa]ri[\wà-ÿ]*|colabora[\wà-ÿ]*|collaborat[\wà-ÿ]*|coopera[\wà-ÿ]*|cuidado|\bcaring\b|conviv[êe]ncia|moradores|inhabitants|cidad[ãa]os?\b|coletiv[\wà-ÿ]*|collective/gi,
};
export const LENS_NAMES: Record<LensId, Text> = { SPI: { pt: "Prosperidade", en: "Prosperity" }, HCE: { pt: "Consciência", en: "Consciousness" }, GAP: { pt: "Desafios globais", en: "Global challenges" }, CWB: { pt: "Bem-estar coletivo", en: "Collective wellbeing" }, UXD: { pt: "Experiência digna", en: "Dignified experience" } };

/** O limite de palavra do JavaScript ignora letras acentuadas: sem isto, "áudio" e "água" passam em branco. */
const cache = new Map<RegExp, RegExp>();
const words = (re: RegExp) => { let r = cache.get(re); if (!r) cache.set(re, r = new RegExp(re.source.replace(/\\b/g, "(?:(?<![\\wà-ÿ])(?=[\\wà-ÿ])|(?<=[\\wà-ÿ])(?![\\wà-ÿ]))"), re.flags)); return r; };
export function readPurpose(snap: Snapshot, a: Assessment): Purpose {
  const p = new Project(snap), lead = leadParagraph(p), read = p.readme?.text != null;
  const declared = a.impact.find((i) => i.stage === "declared"), stages = a.impact.map((i) => i.stage);
  const plain = (s: string) => s.replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/\]\([^)]*\)/g, "]").replace(/[*_`]/g, "");
  const name = snap.facts.fullName.split("/")[1]!.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ");
  const head = plain(`${name}\n${snap.facts.description ?? ""}\n${snap.facts.topics.join(" ")}\n${lead?.text ?? ""}`), body = plain((p.readme?.text ?? "").slice(0, 8000));
  const count = (re: RegExp, s: string) => { const m = new Map<string, number>(); for (const x of s.matchAll(words(re))) { const k = x[0].toLowerCase(); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const find = (re: RegExp, s: string) => [...count(re, s).keys()];
  // Basta um termo na apresentação do projeto; no resto do README, dois termos diferentes.
  const pick = (table: Record<string, RegExp>, max: number) => Object.entries(table).flatMap(([id, re]) => { const h = find(re, head), b = count(re, body), terms = [...new Set([...h, ...b.keys()])]; return h.length || b.size >= 2 ? [{ id, re, terms: terms.slice(0, 3), w: h.length * 4 + b.size + Math.min(4, [...b.values()].reduce((x, y) => x + y, 0) / 4) }] : []; }).sort((x, y) => y.w - x.w).slice(0, max);
  // Em site estático, o conteúdo das páginas também é onde o assunto se desenvolve.
  const docs = snap.own.filter((f) => f.text != null && f !== p.readme && /\.(md|mdx|rst|adoc|html)$/i.test(f.path)), code = p.source.filter((f) => f.text != null);
  const themes = pick(THEME_TERMS, 3).map(({ id, re, terms }): Subject => {
    const d = docs.filter((f) => find(re, plain(f.text!.slice(0, 20_000).replace(/<[^>]*>/g, " "))).length >= 2).length;
    // Nomes em código vêm colados: separa antes de procurar.
    const c = code.filter((f) => find(re, `${f.path} ${f.text!.slice(0, 20_000)}`.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_/.]/g, " ")).length > 0).length;
    return { id, terms, docs: d, code: c, depth: c >= Math.max(3, code.length * 0.08) ? 3 : d >= 2 ? 2 : 1 };
  });
  const connections = pick(TERMS, 2).map(({ id, terms }) => ({ id, terms }));
  const built = stages.includes("potential") || stages.includes("demonstrated") || themes.some((t) => t.depth === 3);
  const lens = (id: LensId, terms: string[], ok = built): Lens => ({ id, terms: terms.slice(0, 3), band: terms.length ? (ok ? "40–59" : "20–39") : null });
  const text = `${head}\n${body}`, a11y = a.criteria.find((c) => c.criterionId === "F3");
  const two = (re: RegExp) => { const h = find(re, head), all = [...new Set([...h, ...find(re, text)])]; return h.length || all.length >= 2 ? all : []; };
  const sky: Lens[] = [lens("SPI", two(LENS_TERMS.SPI)), lens("HCE", two(LENS_TERMS.HCE)), lens("GAP", connections.map((c) => CHALLENGE_NAMES[c.id]!.pt.toLowerCase())), lens("CWB", two(LENS_TERMS.CWB)),
    lens("UXD", a11y?.status === "scored" ? [...new Set(a11y.evidence.filter((e) => e.path).map((e) => e.path!))] : [], (a11y?.score ?? 0) >= 2)];
  return { themes, sky, statement: declared && read ? (lead?.text ?? declared.statement) : null, url: declared?.evidence.find((e) => e.url)?.url ?? null, stage: stages.includes("demonstrated") ? "demonstrated" : stages.includes("potential") ? "potential" : stages.includes("declared") ? "declared" : "none",
    audience: (a.criteria.find((c) => c.criterionId === "E2")?.score ?? 0) >= 2, connections };
}
