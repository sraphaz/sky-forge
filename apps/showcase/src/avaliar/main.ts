import displayFont from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url";
import textFont from "@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url";
import type { CriterionResult } from "../../../../packages/engine/src/types.ts";
import { esc, type CardData, type TierId } from "../../../../packages/ui/src/card.ts";
import { demoCard, STARS, TIERS } from "./demo";
import { parseLogin } from "./github";
import { calm, cardPng, portrait, SkyCard } from "../../../../packages/ui/src/sky-card.ts";
import type { FromWorker, Portfolio, ProjectResult, Totals } from "./types";

interface Meta { comps: Record<string, string[]>; dims: Record<string, string>; crits: Record<string, { name: string; rubric: string[] }> }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const meta: Meta = JSON.parse($("saf-meta").textContent!);
const CONF = { high: "alta", medium: "média", low: "baixa" } as const;
const ROLE: Record<string, string> = { author: "Autoria", maintainer: "Mantém o projeto", collaborator: "Projeto de equipe", contributor: "Contribuição pontual", unverified: "Autoria não verificada", fork: "Fork" };
const KIND: Record<string, string> = { library: "biblioteca", cli: "ferramenta de linha de comando", application: "aplicação", service: "serviço", content: "conteúdo", community_platform: "plataforma comunitária", experiment: "experimento" };
const page = new URL(location.href).pathname;
const link = (u: string, vs?: string) => `${page}?u=${encodeURIComponent(u)}${vs ? `&vs=${encodeURIComponent(vs)}` : ""}`;
const show = (id: "idle" | "scan" | "result" | "versus" | "problem") => { for (const s of ["idle", "scan", "result", "versus", "problem"]) $(s).hidden = s !== id; };
const say = (t: string) => { $("live").textContent = t; };
const safeUrl = (u?: string) => (u && /^https:\/\/github\.com\//.test(u) ? u : null);

const HOUR = 3_600_000, key = (l: string) => `sky-avaliar:1:${l.toLowerCase()}`;
const recall = (l: string): Portfolio | null => { try { const p = JSON.parse(sessionStorage.getItem(key(l)) ?? "null") as Portfolio | null; return p && Date.now() - p.at < HOUR ? p : null; } catch { return null; } };
const keep = (p: Portfolio) => { try { sessionStorage.setItem(key(p.info.login), JSON.stringify(p)); } catch { /* sem espaço: lê de novo da próxima vez */ } };

const EMPTY: Totals = { competences: [], level: 1, tier: "explorer", xp: 0, floor: 0, next: null, achievements: [], evidence: 0 };
const toCard = (login: string, name: string, avatar: string | null, projects: number, t: Totals): CardData => ({ login, name, avatar, tier: { id: t.tier as TierId, name: TIERS.find((x) => x.id === t.tier)!.name }, level: t.level, preview: true, projects, evidence: t.evidence, method: "SAF 1.0.0",
  stars: STARS.map((s) => { const c = t.competences.find((x) => x.id === s.id); return { id: s.id, label: s.label, score: c?.score ?? null, projects: c?.projects ?? 0 }; }) });
let runId = 0, activeScan: Worker | null = null;

function scan(login: string, onAvatar: (d: CardData) => SkyCard, position = "", token = runId): Promise<{ p: Portfolio; avatar: string | null }> {
  const list = $("scan-list"), title = $("scan-title"), now = $("scan-now");
  list.innerHTML = ""; title.textContent = `${position}Procurando ${login}`; now.textContent = "";
  return new Promise((ok, no) => {
    activeScan?.terminate();
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    activeScan = w;
    const p: Portfolio = { info: null!, projects: [], totals: EMPTY, at: Date.now() };
    let card: SkyCard, avatar: string | null = null, moving: Promise<void> = Promise.resolve();
    const row = (n: string) => list.querySelector<HTMLElement>(`[data-p="${CSS.escape(n)}"]`)!;
    const stale = () => token !== runId || !!(activeScan && activeScan !== w);
    w.onerror = () => { if (activeScan === w) activeScan = null; w.terminate(); if (!stale()) no(new Error("Este navegador não conseguiu iniciar a leitura. Atualize a página ou tente outro navegador.")); };
    // Uma mensagem por vez: a carta só avança quando o retrato já chegou.
    let queue: Promise<unknown> = Promise.resolve();
    w.onmessage = (e: MessageEvent<FromWorker>) => { queue = queue.then(() => handle(e.data)); };
    async function handle(m: FromWorker) {
      if (stale()) { w.terminate(); return; }
      switch (m.type) {
        case "profile": {
          const { type: _, ...info } = m; p.info = info;
          title.textContent = `${position}Lendo ${info.name}`;
          list.innerHTML = info.projects.map((n) => `<li data-p="${esc(n)}"><span class="orb" aria-hidden="true"></span><span class="pn">${esc(n)}</span><span class="ps">na fila</span></li>`).join("");
          avatar = await portrait(info.avatarUrl);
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
        case "done": if (activeScan === w) activeScan = null; w.terminate(); await moving; if (!p.note) keep(p); if (!stale()) ok({ p, avatar }); break;
        case "error": if (activeScan === w) activeScan = null; w.terminate(); if (!stale()) no(new Error(m.message)); break;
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
function steps(p: Portfolio): string {
  const all = p.projects.filter((x) => x.role === "author" || x.role === "maintainer").flatMap((x) => x.assessment.recommendations.slice(0, 4).map((r) => ({ ...r, project: x.name }))).sort((a, b) => b.priority - a.priority);
  const seen = new Set<string>(), top = all.filter((r) => !seen.has(r.criterionId) && seen.add(r.criterionId)).slice(0, 3);
  return top.length ? `<ol class="next">${top.map((r) => `<li><strong>${esc(meta.crits[r.criterionId]!.name)}</strong><p>${esc(r.text.pt)}</p><span class="fine">Em ${esc(r.project)}, esforço ${{ S: "pequeno", M: "médio", L: "grande" }[r.effort]}</span></li>`).join("")}</ol>` : `<p class="mk-body">Nenhuma recomendação para os projetos de autoria própria lidos.</p>`;
}
function back(p: Portfolio): string {
  return `<div class="back"><h3>O que sustenta esta carta</h3><dl>${STARS.map((s) => { const c = p.totals.competences.find((x) => x.id === s.id); return `<div><dt>${s.full}</dt><dd>${c ? `${c.projects} ${c.projects === 1 ? "projeto" : "projetos"}, confiança ${CONF[c.confidence]}` : "sem evidência suficiente"}</dd></div>`; }).join("")}</dl><p>Cada nota é a média dos três melhores projetos de autoria própria. Não é uma nota da pessoa.</p></div>`;
}

let current: { card: SkyCard; p: Portfolio } | null = null;
function result(p: Portfolio, avatar: string | null) {
  const data = toCard(p.info.login, p.info.name, avatar, p.projects.length, p.totals), t = p.totals;
  document.title = `${p.info.name} · Skyforge`;
  $("r-name").textContent = p.info.name;
  const strong = [...t.competences].sort((a, b) => b.score - a.score).slice(0, 2).map((c) => STARS.find((s) => s.id === c.id)!.full.toLowerCase());
  $("r-lead").textContent = strong.length ? `Nos ${p.projects.length} projetos lidos, os pontos mais fortes são ${strong.join(" e ")}.` : "Ainda não há o bastante, nos projetos lidos, para montar as competências.";
  const el = $("r-card"); el.classList.remove("flipped"); el.innerHTML = `<div class="sky-flip"><div class="sky-face"></div><div class="sky-back">${back(p)}</div><span class="sky-shine" aria-hidden="true"></span></div>`; el.querySelector<HTMLElement>(".sky-back")!.inert = true;
  const card = new SkyCard(el, data); current = { card, p };
  $("r-flip").setAttribute("aria-pressed", "false"); $("r-flip").textContent = "Ver o verso";
  $("r-comp").innerHTML = STARS.map((s) => { const c = t.competences.find((x) => x.id === s.id); return `<li><div class="comp-h"><strong>${s.full}</strong>${c ? `<b>${c.score}</b>` : `<span class="fine">sem evidência</span>`}</div><span class="track" aria-hidden="true"><i style="--w:${c?.score ?? 0}%"></i></span><p>${s.hint}</p>${c ? proof(p, s.id) : ""}</li>`; }).join("");
  const tier = TIERS.findIndex((x) => x.id === t.tier), nx = t.next;
  $("r-path").innerHTML = `<div class="path-now"><strong>${TIERS[tier]!.name}, nível ${t.level}</strong><span class="fine">${nx ? `faltam ${nx - t.xp} pontos para o nível ${t.level + 1}` : "nível máximo"}</span></div><span class="track big" aria-hidden="true"><i style="--w:${nx ? Math.round(((t.xp - t.floor) / (nx - t.floor)) * 100) : 100}%"></i></span><ol class="tiers">${TIERS.map((x, i) => `<li class="${i === tier ? "is" : i < tier ? "was" : ""}"${i === tier ? ' aria-current="step"' : ""}>${x.name}<small>${x.from}</small></li>`).join("")}</ol>`;
  $("r-ach").innerHTML = t.achievements.map((a) => `<li class="${a.project ? "won" : ""}"><span class="seal" aria-hidden="true"></span><div><strong>${esc(a.name)}</strong><p>${esc(a.rule)}</p><span class="fine">${a.project ? `Demonstrada em ${esc(a.project)}` : "Ainda não demonstrada"}</span></div></li>`).join("");
  $("r-next").innerHTML = steps(p); $("r-projects").innerHTML = p.projects.map(project).join("");
  const n: string[] = [];
  if (p.info.others) n.push(`Foram lidos os ${p.projects.length} projetos próprios mais recentes. Outros ${p.info.others} ficaram fora.`);
  if (p.info.forks) n.push(`${p.info.forks} forks não contam como obra da pessoa.`);
  if (p.projects.some((x) => x.assessment.limitations.some((l) => /amostra/.test(l.pt)))) n.push("Projetos grandes foram lidos por amostra, com confiança reduzida.");
  if (p.note) n.push(`A leitura parou antes do fim. ${p.note}`);
  $("r-notes").innerHTML = n.map((x) => `<li>${esc(x)}</li>`).join("");
  $<HTMLInputElement>("vs-input").value = "";
  show("result"); el.classList.add("flare"); void card.update(data); say(`Leitura de ${p.info.name} concluída.`); $("r-name").focus({ preventScroll: true }); scrollTo({ top: 0 });
}
function versus(a: { p: Portfolio; avatar: string | null }, b: { p: Portfolio; avatar: string | null }) {
  document.title = `${a.p.info.name} e ${b.p.info.name} · Skyforge`;
  const cards = [a, b].map((x, i) => { const d = toCard(x.p.info.login, x.p.info.name, x.avatar, x.p.projects.length, x.p.totals), el = $(i ? "v-b" : "v-a"); el.innerHTML = '<div class="sky-flip"><div class="sky-face"></div><span class="sky-shine" aria-hidden="true"></span></div>'; return { c: new SkyCard(el, d), d }; });
  $("v-title").textContent = `${a.p.info.name} e ${b.p.info.name}`;
  const get = (p: Portfolio, id: string) => p.totals.competences.find((c) => c.id === id);
  $("v-rows").innerHTML = `<thead><tr><th scope="col">${esc(a.p.info.name)}</th><th scope="col">Competência</th><th scope="col">${esc(b.p.info.name)}</th></tr></thead><tbody>${STARS.map((s, i) => { const x = get(a.p, s.id), y = get(b.p, s.id), cell = (c: typeof x, side: string) => `<td class="${side}"><span class="track" aria-hidden="true"><i style="--w:${c?.score ?? 0}%;--d:${i * 90}ms"></i></span><b>${c?.score ?? "·"}</b>${c ? "" : '<span class="sr">sem evidência</span>'}</td>`; return `<tr>${cell(x, "l")}<th scope="row">${s.full}</th>${cell(y, "r")}</tr>`; }).join("")}</tbody>`;
  const best = (p: Portfolio, q: Portfolio) => STARS.filter((s) => {
    const x = get(p, s.id)?.score, y = get(q, s.id)?.score;
    return x != null && y != null && x - y >= 8;
  }).map((s) => s.full.toLowerCase());
  const line = (p: Portfolio, q: Portfolio) => { const l = best(p, q); return l.length ? `<li><strong>${esc(p.info.name)}</strong> tem notas mais altas em ${l.join(", ").replace(/, ([^,]*)$/, " e $1")}.</li>` : ""; };
  $("v-read").innerHTML = line(a.p, b.p) + line(b.p, a.p) || "<li>As duas cartas são parecidas nas sete competências.</li>";
  show("versus"); cards.forEach(({ c, d }) => void c.update(d)); $("v-title").focus({ preventScroll: true }); scrollTo({ top: 0 });
}
function problem(m: string) { $("p-text").textContent = m; show("problem"); $("p-title").focus(); }

async function read(login: string, position = "", token = runId): Promise<{ p: Portfolio; avatar: string | null }> {
  const had = recall(login);
  if (had) return { p: had, avatar: await portrait(had.info.avatarUrl) };
  show("scan");
  const el = $("scan-card"); el.innerHTML = '<div class="sky-flip"><div class="sky-face"></div></div>';
  let card = new SkyCard(el, toCard(login, login, null, 0, EMPTY));
  return scan(login, (d) => { void card.update(d, 1); return card; }, position, token);
}
async function start() {
  const token = ++runId;
  activeScan?.terminate(); activeScan = null;
  const q = new URLSearchParams(location.search), raw = q.get("u"), other = q.get("vs");
  if (!raw) { document.title = document.documentElement.dataset.title!; show("idle"); return; }
  const u = parseLogin(raw), v = other ? parseLogin(other) : null;
  for (const i of document.querySelectorAll<HTMLInputElement>("[data-login]")) i.value = u ?? raw;
  if (!u || (other && !v)) return problem("Isso não parece um nome de usuário do GitHub. Use só o nome, como em github.com/nome.");
  try {
    const a = await read(u, v ? "1 de 2. " : "", token);
    if (token !== runId) return;
    if (v) {
      const b = await read(v, "2 de 2. ", token);
      if (token !== runId) return;
      versus(a, b);
    } else result(a.p, a.avatar);
  } catch (e) { if (token === runId) problem(e instanceof Error ? e.message : "Algo falhou. Tente de novo."); }
}
const go = (u: string) => { history.pushState(null, "", u); void start(); };

for (const f of document.querySelectorAll<HTMLFormElement>("form[data-search]")) f.addEventListener("submit", (e) => { e.preventDefault(); const v = f.querySelector("input")!.value.trim(); if (v) go(link(parseLogin(v) ?? v)); });
$("vs-form").addEventListener("submit", (e) => { e.preventDefault(); const v = $<HTMLInputElement>("vs-input").value.trim(); if (v && current) go(link(current.p.info.login, parseLogin(v) ?? v)); });
$("r-flip").addEventListener("click", () => { const el = $("r-card"), on = el.classList.toggle("flipped"); $("r-flip").setAttribute("aria-pressed", String(on)); $("r-flip").textContent = on ? "Ver a frente" : "Ver o verso"; el.querySelector<HTMLElement>(".sky-back")!.inert = !on; });
const toast = (t: string) => { const x = $("toast"); x.textContent = t; x.classList.add("in"); setTimeout(() => x.classList.remove("in"), 2600); };
$("r-png").addEventListener("click", async () => {
  if (!current) return;
  try { const b = await cardPng(current.card.data, { display: displayFont, text: textFont }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `skyforge-${current.p.info.login}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); toast("Imagem baixada"); } catch { toast("Não foi possível gerar a imagem"); }
});
$("r-link").addEventListener("click", async () => { if (!current) return; const u = new URL(link(current.p.info.login), location.href).href; try { await navigator.clipboard.writeText(u); toast("Link copiado"); } catch { prompt("Copie o link:", u); } });
$("p-retry").addEventListener("click", () => void start());
addEventListener("popstate", () => void start());

const demo = new SkyCard($("demo-card"), demoCard("integrator"));
const settle = () => void demo.update(demoCard((document.querySelector<HTMLInputElement>("[name=tier]:checked")?.value as TierId) ?? "integrator"));
for (const r of document.querySelectorAll("[name=tier]")) r.addEventListener("change", settle);
if (calm()) settle(); else setTimeout(settle, 150);
void start();
