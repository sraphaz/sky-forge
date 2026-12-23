import displayFont from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url";
import textFont from "@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url";
import type { CriterionResult } from "../../../../packages/engine/src/types.ts";
import { esc, renderCard, type CardData, type TierId } from "../../../../packages/ui/src/card.ts";
import { CHALLENGE_NAMES, LENS_NAMES, THEME_NAMES, type LensId } from "../../../../packages/engine/src/humanity.ts";
import { AS_STRENGTH, together, type Holder } from "../../../../packages/engine/src/together.ts";
import { renderUnion } from "../../../../packages/ui/src/union.ts";
import { demoCard, STARS, TIERS } from "./demo";
import { parseLogin } from "../../../../packages/engine/src/reader/github.ts";
import { SKILLS, TIER_NAMES } from "../../../../packages/ui/src/labels.ts";
import { renderSeal, renderStrip, workflowFile, type Piece, type Proof } from "../../../../packages/ui/src/readme.ts";
import { calm, cardPng, portrait, SkyCard } from "../../../../packages/ui/src/sky-card.ts";
import type { FromWorker, Portfolio, ProjectResult, Totals } from "./types";

interface Meta { challenges: Record<string, string[]>; critsEn: Record<string, string>; comps: Record<string, string[]>; dims: Record<string, string>; crits: Record<string, { name: string; rubric: string[] }> }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const meta: Meta = JSON.parse($("saf-meta").textContent!);
const CONF = { high: "alta", medium: "média", low: "baixa" } as const;
const ROLE: Record<string, string> = { author: "Autoria", maintainer: "Mantém o projeto", collaborator: "Projeto de equipe", contributor: "Contribuição pontual", unverified: "Autoria não verificada", fork: "Fork" };
const KIND: Record<string, string> = { library: "biblioteca", cli: "ferramenta de linha de comando", application: "aplicação", service: "serviço", content: "conteúdo", community_platform: "plataforma comunitária", experiment: "experimento" };
const page = new URL(location.href).pathname;
const link = (u: string, other?: string) => `${page}?u=${encodeURIComponent(u)}${other ? `&com=${encodeURIComponent(other)}` : ""}`;
const show = (id: "idle" | "scan" | "result" | "pair" | "problem") => { for (const s of ["idle", "scan", "result", "pair", "problem"]) $(s).hidden = s !== id; };
const say = (t: string) => { $("live").textContent = t; };
const safeUrl = (u?: string) => (u && /^https:\/\/github\.com\//.test(u) ? u : null);

const DEPTH = ["", "só na apresentação", "desenvolvido no conteúdo", "presente no código"];
const dots = (n: number, of: number, label: string) => `<span class="pips" role="img" aria-label="${label}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? "f" : ""}"></i>`).join("")}</span>`;
/** Assuntos do portfólio: quantos projetos tratam de cada um e até onde ele chega. */
function subjects(p: Portfolio) {
  const m = new Map<string, { id: string; depth: number; weight: number; projects: { name: string; depth: number; terms: string[] }[] }>();
  for (const x of p.projects) for (const [i, t] of x.purpose.themes.entries()) { const c = m.get(t.id) ?? { id: t.id, depth: 0, weight: 0, projects: [] }; c.depth = Math.max(c.depth, t.depth); c.weight += t.depth * (3 - i); c.projects.push({ name: x.name, depth: t.depth, terms: t.terms }); m.set(t.id, c); }
  return [...m.values()].sort((a, b) => b.weight - a.weight).slice(0, 6);
}
function themesHtml(p: Portfolio): string {
  const l = subjects(p);
  return l.length ? `<ul class="themes">${l.map((t) => `<li><div class="th-h"><strong>${THEME_NAMES[t.id]!.pt}</strong>${dots(t.depth, 3, DEPTH[t.depth]!)}<span class="fine">${DEPTH[t.depth]}</span></div><p>${t.projects.map((x) => `${esc(x.name)} <span class="fine">(${x.terms.map(esc).join(", ")})</span>`).join("; ")}</p></li>`).join("")}</ul>` : '<p class="mk-body">Os projetos lidos não explicam o próprio assunto no README. Uma frase de apresentação em cada um já resolve.</p>';
}
const LENS_ASK: Record<LensId, string> = { SPI: "Que grupo ganha renda, acesso ou autonomia com este projeto, e como você vai saber?", HCE: "Quem usa sai mais capaz e mais consciente do que entrou?", GAP: "Que parte do projeto responde a esse desafio?", CWB: "Que vínculo entre pessoas este projeto fortalece?", UXD: "Quem ainda não consegue usar, e o que falta para conseguir?" };
function skyHtml(p: Portfolio): string {
  return p.projects.map((x, i) => {
    const s = x.purpose, on = s.sky.filter((l) => l.band), ch = s.connections[0], ask = ch ? [meta.challenges[ch.id]?.[0], ch.terms.length ? `Sinais lidos: ${ch.terms.join(", ")}.` : null].filter(Boolean).join(" ") : on[0] ? LENS_ASK[on[0].id] : null;
    return `<details class="proj sky-p"${i ? "" : " open"}><summary><span class="proj-top"><strong>${esc(x.name)}</strong><span>${on.length ? on.map((l) => LENS_NAMES[l.id].pt.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " e $1") : "sem sinais no que foi publicado"}</span></span><span class="lens-row" aria-hidden="true">${s.sky.map((l) => `<i class="${l.band === "40–59" ? "b" : l.band ? "a" : ""}"></i>`).join("")}</span></summary><div class="proj-body">
${s.statement ? `<blockquote>${esc(s.statement)}${safeUrl(s.url ?? undefined) ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer nofollow">Ver no README</a>` : ""}</blockquote>` : '<p class="mk-body">O projeto não declara para que existe.</p>'}
<ul class="lens">${s.sky.map((l) => `<li class="${l.band ? "" : "off"}"><strong>${LENS_NAMES[l.id].pt}</strong><span>${l.band ? `faixa provável ${l.band}` : "sem sinal"}</span>${l.terms.length ? `<small>${l.id === "GAP" ? "Sinais lidos: " : l.id === "UXD" ? "Práticas em: " : "Pelo que diz: "}${l.terms.map(esc).join(", ")}</small>` : ""}</li>`).join("")}</ul>
${ask ? `<p class="ask"><strong>Para confirmar:</strong> ${esc(ask)}</p>` : ""}</div></details>`;
  }).join("");
}
const why = (c: CriterionResult) => esc(c.rationale.pt.replace(/ Leitura por amostra:.*$/, ""));
/** Fortes e fracos por critério, juntando todos os projetos próprios. */
function balance(p: Portfolio): { strong: string; weak: string } {
  const own = p.projects.filter((x) => x.role === "author" || x.role === "maintainer"), by = new Map<string, { id: string; s: { score: number; x: ProjectResult; c: CriterionResult }[] }>();
  for (const x of own) for (const c of x.assessment.criteria) if (c.status === "scored") { const b = by.get(c.criterionId) ?? { id: c.criterionId, s: [] }; b.s.push({ score: c.score!, x, c }); by.set(c.criterionId, b); }
  const all = [...by.values()].map((b) => ({ ...b, avg: b.s.reduce((n, i) => n + i.score, 0) / b.s.length, w: b.s[0]!.c.weight, good: b.s.filter((i) => i.score >= 3), low: b.s.filter((i) => i.score <= 1) }));
  const strong = all.filter((b) => b.avg >= 2.75 && b.good.length).sort((a, b) => b.avg * b.w * Math.sqrt(b.s.length) - a.avg * a.w * Math.sqrt(a.s.length)).slice(0, 5), used = new Set(strong.map((b) => b.id));
  const weak = all.filter((b) => b.avg < 2.5 && !used.has(b.id)).sort((a, b) => (4 - b.avg) * b.w * Math.sqrt(b.s.length) - (4 - a.avg) * a.w * Math.sqrt(a.s.length)).slice(0, 5);
  const of = (n: number, t: number) => (t === 1 ? "no projeto lido" : `em ${n} de ${t} projetos`);
  return {
    strong: strong.length ? `<ul class="bal">${strong.map((b) => { const t = [...b.good].sort((x, y) => y.score - x.score)[0]!, u = safeUrl(t.c.evidence.find((e) => safeUrl(e.url))?.url); return `<li><strong>${esc(AS_STRENGTH[b.id]?.pt ?? meta.crits[b.id]!.name)}</strong><p>${why(t.c)}</p><span class="fine">Bom ${of(b.good.length, b.s.length)}. ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">Ver em ${esc(t.x.name)}</a>` : ""}</span></li>`; }).join("")}</ul>` : '<p class="mk-body">Ainda não há um ponto bem demonstrado na maioria dos projetos.</p>',
    weak: weak.length ? `<ul class="bal weak">${weak.map((b) => { const t = [...b.s].sort((x, y) => x.score - y.score)[0]!, fix = t.x.assessment.recommendations.find((r) => r.criterionId === b.id); return `<li><strong>${esc(meta.crits[b.id]!.name)}</strong><p>${why(t.c)} <span class="fine">Em ${esc(t.x.name)}.</span></p>${fix ? `<p class="fix">${esc(fix.text.pt)} <span class="fine">Esforço ${{ S: "pequeno", M: "médio", L: "grande" }[fix.effort]}.</span></p>` : ""}</li>`; }).join("")}</ul>` : '<p class="mk-body">Nenhum ponto claramente fraco nos projetos lidos.</p>',
  };
}

const HOUR = 3_600_000, key = (l: string) => `sky-avaliar:2:${l.toLowerCase()}`;
const recall = (l: string): Portfolio | null => { try { const p = JSON.parse(sessionStorage.getItem(key(l)) ?? "null") as Portfolio | null; return p && Date.now() - p.at < HOUR ? p : null; } catch { return null; } };
const keep = (p: Portfolio) => { try { sessionStorage.setItem(key(p.info.login), JSON.stringify(p)); } catch { /* sem espaço: lê de novo da próxima vez */ } };

const EMPTY: Totals = { competences: [], level: 1, tier: "explorer", xp: 0, floor: 0, next: null, achievements: [], evidence: 0 };
const toCard = (login: string, name: string, avatar: string | null, projects: number, t: Totals): CardData => ({ login, name, avatar, tier: { id: t.tier as TierId, name: TIERS.find((x) => x.id === t.tier)!.name }, level: t.level, preview: true, projects, evidence: t.evidence, method: "SAF 1.0.0",
  stars: STARS.map((s) => { const c = t.competences.find((x) => x.id === s.id); return { id: s.id, label: s.label, score: c?.score ?? null, projects: c?.projects ?? 0 }; }) });

/** Uma leitura por vez: começar outra, ou voltar no navegador, encerra a anterior. */
let turn = 0, reader: Worker | null = null;
class Stale extends Error {}
const check = (t: number) => { if (t !== turn) throw new Stale(); };

function scan(login: string, onAvatar: (d: CardData) => SkyCard, position = ""): Promise<{ p: Portfolio; avatar: string | null }> {
  const list = $("scan-list"), title = $("scan-title"), now = $("scan-now");
  list.innerHTML = ""; title.textContent = `${position}Procurando ${login}`; now.textContent = "";
  return new Promise((ok, no) => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }), mine = turn;
    reader = w;
    const p: Portfolio = { info: null!, projects: [], totals: EMPTY, at: Date.now() };
    let card: SkyCard, avatar: string | null = null, moving: Promise<void> = Promise.resolve();
    const row = (n: string) => list.querySelector<HTMLElement>(`[data-p="${CSS.escape(n)}"]`)!;
    w.onerror = () => { w.terminate(); no(new Error("Este navegador não conseguiu iniciar a leitura. Atualize a página ou tente outro navegador.")); };
    // Uma mensagem por vez: a carta só avança quando o retrato já chegou.
    let queue: Promise<unknown> = Promise.resolve();
    w.onmessage = (e: MessageEvent<FromWorker>) => { queue = queue.then(() => (mine === turn ? handle(e.data) : undefined)); };
    async function handle(m: FromWorker) {
      switch (m.type) {
        case "profile": {
          const { type: _, ...info } = m; p.info = info;
          title.textContent = `${position}Lendo ${info.name}`;
          list.innerHTML = info.projects.map((n) => `<li data-p="${esc(n)}"><span class="orb" aria-hidden="true"></span><span class="pn">${esc(n)}</span><span class="ps">na fila</span></li>`).join("");
          avatar = await portrait(info.avatarUrl);
          if (mine !== turn) return;
          card = onAvatar(toCard(info.login, info.name, avatar, 0, EMPTY));
          break;
        }
        case "reading": { const r = row(m.project); r.className = "on"; r.style.setProperty("--p", String(m.total ? m.done / m.total : 0)); r.querySelector(".ps")!.textContent = m.total ? `${m.done} de ${m.total} arquivos` : "abrindo"; now.textContent = m.total && m.done === m.total ? "Conferindo e juntando as provas" : "Lendo código, testes, documentação e decisões"; break; }
        case "project": {
          p.projects.push(m.project); p.totals = m.totals;
          const r = row(m.project.name), n = m.project.assessment.criteria.filter((c) => c.status === "scored").length;
          r.className = "done"; r.querySelector(".ps")!.textContent = `${n} pontos conferidos`; say(`${m.project.name} lido.`);
          moving = card!.update(toCard(p.info.login, p.info.name, avatar, p.projects.length, p.totals), 800);
          break;
        }
        case "skipped": { const r = row(m.project); r.className = "skip"; r.querySelector(".ps")!.textContent = "não foi lido"; break; }
        case "partial": p.note = m.message; break;
        case "done": w.terminate(); await moving; if (!p.note) keep(p); ok({ p, avatar }); break;
        case "error": w.terminate(); no(new Error(m.message)); break;
      }
    }
    w.postMessage({ login });
  });
}

const pips = (c: CriterionResult) => (c.status === "scored" ? `<span class="pips" role="img" aria-label="Nível ${c.score} de 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= c.score! ? "f" : ""}"></i>`).join("")}</span>` : `<span class="pips-na">${c.status === "not_applicable" ? "não se aplica" : "sem evidência"}</span>`);
const evidence = (c: CriterionResult) => c.evidence.length ? `<ul class="evid">${c.evidence.map((e) => { const u = safeUrl(e.url), w = e.path ? `${e.path}${e.startLine ? `, linha ${e.startLine}` : ""}` : "abrir no GitHub"; return `<li>${u ? `<a href="${esc(u)}" rel="noopener noreferrer nofollow" target="_blank">${esc(w)}</a>` : e.path ? `<code>${esc(w)}</code>` : ""}${e.note ? ` ${esc(e.note.pt)}` : ""}</li>`; }).join("")}</ul>` : "";
function project(p: ProjectResult, i: number): string {
  const a = p.assessment, dims = a.dimensions.filter((d) => d.applicable && d.score != null);
  return `<details class="proj"${i ? "" : " open"}><summary><span class="proj-top"><strong>${esc(p.name)}</strong><span>${ROLE[p.role]}, ${KIND[a.classification.kind]}</span></span><span class="spark" aria-hidden="true">${dims.map((d) => `<i style="--h:${d.score}%"></i>`).join("")}</span></summary>
<div class="proj-body">${p.description ? `<p class="mk-body">${esc(p.description)}</p>` : ""}
<div class="dims">${dims.map((d) => `<div><span>${esc(meta.dims[d.dimension])}</span><b>${Math.round(d.score!)}</b><span class="track" aria-hidden="true"><i style="--w:${d.score}%"></i></span></div>`).join("")}</div>
<div class="crits">${a.criteria.filter((c) => c.status === "scored").map((c) => `<details><summary><span>${esc(meta.crits[c.criterionId]!.name)}</span>${pips(c)}</summary><div><p>${esc(c.rationale.pt)}</p><p class="fine">Nível: ${esc(meta.crits[c.criterionId]!.rubric[c.score!])}. Confiança ${CONF[c.confidence!]}.</p>${evidence(c)}</div></details>`).join("")}</div>
<p class="fine">${a.criteria.filter((c) => c.status === "insufficient_evidence").length} pontos ficaram sem nota por falta de informação. Isso não prejudica o projeto. <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Abrir no GitHub</a></p></div></details>`;
}
/** Os arquivos por trás de uma competência: o melhor resultado de cada critério, com o projeto de origem. */
function proof(p: Portfolio, id: string): string {
  const own = p.projects.filter((x) => x.role === "author" || x.role === "maintainer");
  const best = meta.comps[id]!.flatMap((k) => { const all = own.flatMap((x) => x.assessment.criteria.filter((c) => c.criterionId === k && c.status === "scored").map((c) => ({ c, name: x.name }))).sort((a, b) => b.c.score! - a.c.score!); return all[0] ? [all[0]] : []; });
  return `<details class="proof"><summary>Ver os arquivos</summary><ul>${best.map(({ c, name }) => { const e = c.evidence.find((x) => safeUrl(x.url)), u = safeUrl(e?.url); return `<li><span>${esc(meta.crits[k(c)]!.name)}</span>${pips(c)}<small>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(name)}${e!.path ? `, ${esc(e!.path)}` : ""}</a>` : esc(name)}</small></li>`; }).join("")}</ul></details>`;
}
const k = (c: CriterionResult) => c.criterionId;
function back(p: Portfolio): string {
  return `<div class="back"><h3>O que sustenta esta carta</h3><dl>${STARS.map((s) => { const c = p.totals.competences.find((x) => x.id === s.id); return `<div><dt>${s.full}</dt><dd>${c ? `${c.projects} ${c.projects === 1 ? "projeto" : "projetos"}, confiança ${CONF[c.confidence]}` : "sem evidência suficiente"}</dd></div>`; }).join("")}</dl><p>Cada nota é a média dos três melhores projetos de autoria própria. Não é uma nota da pessoa.</p></div>`;
}

/** README do perfil: prévia fiel do que a ação do GitHub vai publicar. */
function readme() {
  if (!current) return;
  const f = new FormData($<HTMLFormElement>("rm-form")), lang = f.get("lang") === "en" ? "en" : "pt", pieces = f.getAll("piece") as Piece[], { p, card } = current, login = p.info.login;
  const d: CardData = { ...card.data, preview: false, tier: { id: card.data.tier.id, name: TIER_NAMES[card.data.tier.id][lang] }, stars: card.data.stars.map((s) => ({ ...s, label: SKILLS[s.id]![lang][0] })) };
  const own = p.projects.filter((x) => x.role === "author" || x.role === "maintainer"), name = (id: string) => AS_STRENGTH[id]?.[lang] ?? (lang === "en" ? meta.critsEn[id]! : meta.crits[id]!.name);
  const proofs: Proof[] = [...p.totals.competences].sort((a, b) => b.score - a.score).flatMap((c) => {
    const items = meta.comps[c.id]!.flatMap((id) => own.flatMap((x) => x.assessment.criteria.filter((r) => r.criterionId === id && r.status === "scored" && r.score! >= 3).map((r) => ({ r, x, url: r.evidence.find((e) => e.url && e.path)?.url }))).filter((i) => i.url).sort((a, b) => b.r.score! - a.r.score!).slice(0, 1)).sort((a, b) => b.r.score! - a.r.score!).slice(0, 2);
    return items.length ? [{ skill: SKILLS[c.id]![lang][1], score: c.score, items: items.map((i) => ({ name: name(i.r.criterionId), project: i.x.name, url: i.url! })) }] : [];
  }).slice(0, 3);
  const html: string[] = [];
  if (pieces.includes("strip")) html.push(`<div class="rm-strip">${renderStrip(d, { lang, id: "rm" })}</div>`);
  if (pieces.includes("card")) html.push(`<div class="rm-card">${renderCard(d, { lang, id: "rmc" })}</div>`);
  if (pieces.includes("seal")) html.push(`<div>${renderSeal(d, { lang })}</div>`);
  if (pieces.includes("text")) html.push(`<h3>${lang === "en" ? "What my projects show" : "O que meus projetos mostram"}</h3><ul>${proofs.map((x) => `<li><strong>${esc(x.skill)}</strong>: ${x.items.map((i) => `${esc(i.name.charAt(0).toLowerCase() + i.name.slice(1))} (${safeUrl(i.url) ? `<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(i.project)}</a>` : esc(i.project)})`).join(", ")}</li>`).join("")}</ul>`);
  const about = subjects(p).slice(0, 3).map((t) => THEME_NAMES[t.id]![lang].toLowerCase());
  if (pieces.includes("text") && about.length) html.splice(html.length - 1, 0, `<p>${lang === "en" ? "My projects are about" : "Meus projetos tratam de"} ${esc(about.join(", ").replace(/, ([^,]*)$/, lang === "en" ? " and $1" : " e $1"))}.</p>`);
  $("rm-view").innerHTML = html.join("") || '<p class="mk-body">Escolha pelo menos uma peça.</p>';
  $("rm-user").textContent = `${login} / README.md`;
  const flow = workflowFile(pieces, lang), has = p.info.profileRepo;
  $("rm-code").textContent = flow;
  const add = $<HTMLAnchorElement>("rm-add"), make = $<HTMLAnchorElement>("rm-make");
  $("rm-step-make").hidden = !!has; make.href = `https://github.com/new?name=${encodeURIComponent(login)}&visibility=public`; make.textContent = `Criar o repositório ${login}/${login}`;
  add.href = `https://github.com/${login}/${login}/new/${encodeURIComponent(has ?? "main")}?filename=${encodeURIComponent(".github/workflows/skyforge.yml")}&value=${encodeURIComponent(flow)}`;
  add.classList.toggle("off", !pieces.length); add.toggleAttribute("aria-disabled", !pieces.length);
}

let current: { card: SkyCard; p: Portfolio } | null = null;
function result(p: Portfolio, avatar: string | null) {
  const data = toCard(p.info.login, p.info.name, avatar, p.projects.length, p.totals), t = p.totals;
  document.title = `${p.info.name} · Skyforge`;
  $("r-name").textContent = p.info.name;
  const strong = [...t.competences].sort((a, b) => b.score - a.score).slice(0, 2).map((c) => STARS.find((s) => s.id === c.id)!.full.toLowerCase());
  const about = subjects(p).slice(0, 3).map((t) => THEME_NAMES[t.id]!.pt.toLowerCase());
  $("r-lead").textContent = (about.length ? `Projetos sobre ${and(about)}. ` : "") + (strong.length ? `Os pontos mais fortes são ${strong.join(" e ")}.` : "Ainda não há o bastante, nos projetos lidos, para montar as competências.");
  const el = $("r-card"); el.classList.remove("flipped"); el.innerHTML = `<div class="sky-flip"><div class="sky-face"></div><div class="sky-back">${back(p)}</div><span class="sky-shine" aria-hidden="true"></span></div>`; el.querySelector<HTMLElement>(".sky-back")!.inert = true;
  const card = new SkyCard(el, data); current = { card, p };
  $("r-flip").setAttribute("aria-pressed", "false"); $("r-flip").textContent = "Ver o verso";
  $("r-comp").innerHTML = STARS.map((s) => { const c = t.competences.find((x) => x.id === s.id); return `<li><div class="comp-h"><strong>${s.full}</strong>${c ? `<b>${c.score}</b>` : `<span class="fine">sem evidência</span>`}</div><span class="track" aria-hidden="true"><i style="--w:${c?.score ?? 0}%"></i></span><p>${s.hint}</p>${c ? proof(p, s.id) : ""}</li>`; }).join("");
  const tier = TIERS.findIndex((x) => x.id === t.tier), nx = t.next;
  $("r-path").innerHTML = `<div class="path-now"><strong>${TIERS[tier]!.name}, nível ${t.level}</strong><span class="fine">${nx ? `faltam ${nx - t.xp} pontos para o nível ${t.level + 1}` : "nível máximo"}</span></div><span class="track big" aria-hidden="true"><i style="--w:${nx ? Math.round(((t.xp - t.floor) / (nx - t.floor)) * 100) : 100}%"></i></span><ol class="tiers">${TIERS.map((x, i) => `<li class="${i === tier ? "is" : i < tier ? "was" : ""}"${i === tier ? ' aria-current="step"' : ""}>${x.name}<small>${x.from}</small></li>`).join("")}</ol>`;
  $("r-ach").innerHTML = t.achievements.map((a) => `<li class="${a.project ? "won" : ""}"><span class="seal" aria-hidden="true"></span><div><strong>${esc(a.name)}</strong><p>${esc(a.rule)}</p><span class="fine">${a.project ? `Demonstrada em ${esc(a.project)}` : "Ainda não demonstrada"}</span></div></li>`).join("");
  const bal = balance(p); $("r-strong").innerHTML = bal.strong; $("r-weak").innerHTML = bal.weak; $("r-themes").innerHTML = themesHtml(p); $("r-sky").innerHTML = skyHtml(p);
  try { localStorage.setItem("sky-login", p.info.login); } catch { /* sem armazenamento */ }
  $("r-projects").innerHTML = p.projects.map(project).join("");
  const n: string[] = [];
  if (p.info.others) n.push(`Foram lidos os ${p.projects.length} projetos próprios mais recentes. Outros ${p.info.others} ficaram fora.`);
  if (p.info.forks) n.push(`${p.info.forks} forks não contam como obra da pessoa.`);
  if (p.projects.some((x) => x.assessment.limitations.some((l) => /amostra/.test(l.pt)))) n.push("Projetos grandes foram lidos por amostra, com confiança reduzida.");
  if (p.note) n.push(`A leitura parou antes do fim. ${p.note}`);
  $("r-notes").innerHTML = n.map((x) => `<li>${esc(x)}</li>`).join("");
  $<HTMLInputElement>("with-input").value = ""; readme();
  show("result"); el.classList.add("flare"); void card.update(data); say(`Leitura de ${p.info.name} concluída.`); $("r-name").focus({ preventScroll: true }); scrollTo({ top: 0 });
}
const and = (l: string[]) => l.join(", ").replace(/, ([^,]*)$/, " e $1");
function pair(x: Portfolio, y: Portfolio) {
  const names = [x.info.name, y.info.name] as [string, string], [A, B] = names.map(esc) as [string, string], who = [A, B];
  document.title = `${names[0]} e ${names[1]} · Skyforge`;
  const side = (p: Portfolio) => ({ projects: p.projects, competences: p.totals.competences }), r = together(side(x), side(y), STARS.map((s) => s.id));
  const label = (h: Holder) => (h == null ? "ainda não aparece" : h === "both" ? "em comum" : names[h]);
  $("j-title").textContent = `O que ${names[0]} e ${names[1]} somam`;
  const has = (h: Holder) => and(r.sky.filter((s) => s.holder === h).map((s) => STARS.find((k) => k.id === s.id)!.full.toLowerCase()));
  $("j-lead").innerHTML = ([0, 1] as const).map((k) => (has(k) ? `<strong>${who[k]}</strong> traz mais em ${has(k)}. ` : "")).join("") + (has("both") ? `Há equilíbrio em ${has("both")}.` : "");
  $("j-sky").innerHTML = renderUnion(names, r.sky.map((s) => ({ label: STARS.find((k) => k.id === s.id)!.label, scores: s.scores, holder: s.holder, who: label(s.holder) })), r.sky.map((s) => `${STARS.find((k) => k.id === s.id)!.full}: ${label(s.holder)}`).join(". "));
  const crit = (id: string) => esc(meta.crits[id]!.name);
  $("j-offers").innerHTML = ([0, 1] as const).map((k) => { const l = r.offers[k].slice(0, 4), to = who[k ? 0 : 1]; return `<section><h3>${who[k]} pode levar a ${to}</h3>${l.length ? `<ul>${l.map((o) => { const u = safeUrl(o.source.evidence?.url), at = `${esc(o.source.project)}${o.source.evidence?.path ? `, ${esc(o.source.evidence.path)}` : ""}`; return `<li><strong>${crit(o.criterionId)}</strong><p>${esc(o.need.text.pt)}</p><span class="fine">Falta em ${esc(o.need.project)}. Exemplo pronto: ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${at}</a>` : at}</span></li>`; }).join("")}</ul>` : `<p class="mk-body">Nos projetos lidos, ${to} já demonstra o que ${who[k]} demonstra. A troca pode estar no que não é público.</p>`}</section>`; }).join("");
  $("j-shared").innerHTML = r.shared.length ? `<ul class="tags">${r.shared.map((c) => `<li>${AS_STRENGTH[c]?.pt ?? crit(c)}</li>`).join("")}</ul>` : '<p class="mk-body">Ainda não há um ponto forte nos dois perfis.</p>';
  $("j-open").innerHTML = r.open.length ? `<ul class="next">${r.open.slice(0, 4).map((o) => `<li><strong>${crit(o.criterionId)}</strong><p>${esc(o.text.pt)}</p></li>`).join("")}</ul>` : '<p class="mk-body">Em todos os pontos conferidos, pelo menos um dos perfis já tem boa base.</p>';
  const l = r.languages, parts = [l.shared.length ? `Em comum: ${esc(and(l.shared))}.` : "", ...([0, 1] as const).map((k) => (l.only[k].length ? `${who[k]} traz ${esc(and(l.only[k]))}.` : ""))].filter(Boolean);
  $("j-langs").innerHTML = parts.join(" "); $("j-langs").hidden = !parts.length;
  show("pair"); say(`Leitura de ${names[0]} e ${names[1]} concluída.`); $("j-title").focus({ preventScroll: true }); scrollTo({ top: 0 });
}
function problem(m: string) { $("p-text").textContent = m; show("problem"); $("p-title").focus(); }

async function read(login: string, mine: number, position = ""): Promise<{ p: Portfolio; avatar: string | null }> {
  const had = recall(login);
  if (had) { const avatar = await portrait(had.info.avatarUrl); check(mine); return { p: had, avatar }; }
  show("scan");
  const el = $("scan-card"); el.innerHTML = '<div class="sky-flip"><div class="sky-face"></div></div>';
  let card = new SkyCard(el, toCard(login, login, null, 0, EMPTY));
  const r = await scan(login, (d) => { void card.update(d, 1); return card; }, position); check(mine); return r;
}
async function start() {
  const mine = ++turn; reader?.terminate(); reader = null;
  const q = new URLSearchParams(location.search), raw = q.get("u"), other = q.get("com");
  if (!raw) { document.title = document.documentElement.dataset.title!; try { const l = localStorage.getItem("sky-login"); if (l) $<HTMLInputElement>("q-idle").value ||= l; } catch { /* sem armazenamento */ } show("idle"); return; }
  const u = parseLogin(raw), v = other ? parseLogin(other) : null;
  for (const i of document.querySelectorAll<HTMLInputElement>("[data-login]")) i.value = u ?? raw;
  if (!u || (other && !v)) return problem("Isso não parece um nome de usuário do GitHub. Use só o nome, como em github.com/nome.");
  if (v && v.toLowerCase() === u.toLowerCase()) return problem("Os dois perfis são o mesmo. Escolha outra pessoa para ver o que vocês somam.");
  try {
    const a = await read(u, mine, v ? "1 de 2. " : "");
    if (v) pair(a.p, (await read(v, mine, "2 de 2. ")).p); else result(a.p, a.avatar);
  } catch (e) { if (!(e instanceof Stale) && mine === turn) problem(e instanceof Error ? e.message : "Algo falhou. Tente de novo."); }
}
const go = (u: string) => { history.pushState(null, "", u); void start(); };

for (const f of document.querySelectorAll<HTMLFormElement>("form[data-search]")) f.addEventListener("submit", (e) => { e.preventDefault(); const v = f.querySelector("input")!.value.trim(); if (v) go(link(parseLogin(v) ?? v)); });
$("with-form").addEventListener("submit", (e) => { e.preventDefault(); const v = $<HTMLInputElement>("with-input").value.trim(); if (v && current) go(link(current.p.info.login, parseLogin(v) ?? v)); });
$("r-flip").addEventListener("click", () => { const el = $("r-card"), on = el.classList.toggle("flipped"); $("r-flip").setAttribute("aria-pressed", String(on)); $("r-flip").textContent = on ? "Ver a frente" : "Ver o verso"; el.querySelector<HTMLElement>(".sky-back")!.inert = !on; });
const toast = (t: string) => { const x = $("toast"); x.textContent = t; x.classList.add("in"); setTimeout(() => x.classList.remove("in"), 2600); };
$("r-png").addEventListener("click", async () => {
  if (!current) return;
  try { const b = await cardPng(current.card.data, { display: displayFont, text: textFont }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `skyforge-${current.p.info.login}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); toast("Imagem baixada"); } catch { toast("Não foi possível gerar a imagem"); }
});
$("r-link").addEventListener("click", async () => { if (!current) return; const u = new URL(link(current.p.info.login), location.href).href; try { await navigator.clipboard.writeText(u); toast("Link copiado"); } catch { prompt("Copie o link:", u); } });
$("rm-form").addEventListener("change", readme);
$("rm-add").addEventListener("click", (e) => { if ($("rm-add").classList.contains("off")) e.preventDefault(); });
$("rm-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("rm-code").textContent!); toast("Arquivo copiado"); } catch { getSelection()?.selectAllChildren($("rm-code")); } });
$("j-link").addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.href); toast("Link copiado"); } catch { prompt("Copie o link:", location.href); } });
$("p-retry").addEventListener("click", () => void start());
addEventListener("popstate", () => void start());

const demo = new SkyCard($("demo-card"), demoCard("integrator"));
const settle = () => void demo.update(demoCard((document.querySelector<HTMLInputElement>("[name=tier]:checked")?.value as TierId) ?? "integrator"));
for (const r of document.querySelectorAll("[name=tier]")) r.addEventListener("change", settle);
if (calm()) settle(); else setTimeout(settle, 150);
void start();
