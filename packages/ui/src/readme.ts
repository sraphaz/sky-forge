import { esc, FINISH, type CardData, type CardLang } from "./card.ts";
/** Peças para o README do perfil. Tudo é SVG estático ou Markdown: funciona dentro das regras do GitHub, sem servidor. */
export const SITE = "https://sraphaz.github.io/sky-forge/avaliar/";
export type Piece = "strip" | "card" | "seal" | "text";
export const PIECES: Piece[] = ["strip", "card", "seal", "text"];
export interface Proof { skill: string; score: number; items: { name: string; project: string; url: string }[] }
const START = "<!-- skyforge:start -->", END = "<!-- skyforge:end -->";
const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s);
const DISPLAY = '"Familjen Grotesk Variable",system-ui,sans-serif', BODY = '"Atkinson Hyperlegible Next Variable",system-ui,sans-serif';

/** Faixa larga: constelação, estágio e as sete competências. O desenho se forma uma vez, ao abrir. */
export function renderStrip(d: CardData, o: { lang?: CardLang; light?: boolean; css?: string; id?: string } = {}): string {
  const en = o.lang === "en", f = FINISH[d.tier.id], id = esc(o.id ?? "s"), n = d.stars.length, W = 840, H = 250, CX = 128, CY = 125, R = 88;
  const c = o.light ? { bg: "#f7f9f7", ink: "#1f2426", dim: "#46514e", line: f.glow, track: "#dbe2df", bar: "#146b50", star: "#1f2426" } : { bg: "#1b2022", ink: "#edf0ec", dim: "#b4bdba", line: f.a, track: "#394245", bar: "#5bd0a5", star: "#fff" };
  const at = (i: number, s: number | null) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, r = 14 + ((s ?? 0) / 100) * (R - 14); return [CX + Math.cos(a) * r, CY + Math.sin(a) * r] as const; };
  const pts = d.stars.map((s, i) => at(i, s.score).map((v) => v.toFixed(1)).join(",")).join(" ");
  const stars = d.stars.map((s, i) => { const [x, y] = at(i, s.score); return s.score == null ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="none" stroke="${c.line}" stroke-dasharray="2 2"/>` : `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="9" fill="${c.line}" opacity=".2"/><path d="M0 -6Q0 0 6 0Q0 0 0 6Q0 0 -6 0Q0 0 0 -6Z" fill="${c.star}"/></g>`; }).join("");
  const bars = d.stars.map((s, i) => { const x = 270 + (i % 2) * 280, y = 112 + Math.floor(i / 2) * 34; return `<text x="${x}" y="${y}" class="sl">${esc(s.label)}</text><text x="${x + 250}" y="${y}" text-anchor="end" class="sv">${s.score == null ? "·" : Math.round(s.score)}</text><rect x="${x}" y="${y + 7}" width="250" height="5" rx="2.5" fill="${c.track}"/>${s.score == null ? "" : `<rect class="sb" style="animation-delay:${i * 80}ms" x="${x}" y="${y + 7}" width="${((s.score / 100) * 250).toFixed(1)}" height="5" rx="2.5" fill="${c.bar}"/>`}`; }).join("");
  const sub = `${d.tier.name}, ${en ? "level" : "nível"} ${d.level}. ${d.projects} ${en ? (d.projects === 1 ? "project read" : "projects read") : d.projects === 1 ? "projeto lido" : "projetos lidos"}, ${d.evidence} ${en ? "evidence items" : "evidências"}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sky-strip" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(altText(d, o.lang))}"><style>${o.css ?? ""}
.sky-strip text{font-family:${BODY};fill:${c.ink}}.sky-strip .sn{font:600 27px ${DISPLAY}}.sky-strip .ss{font-size:15px;fill:${c.dim}}.sky-strip .sl{font-size:14px;fill:${c.dim}}.sky-strip .sv{font-size:15px;font-weight:700}.sky-strip .sg{font:600 14px ${DISPLAY};fill:${c.dim}}
.sky-strip .sb{transform-box:fill-box;transform-origin:left;animation:sky-bar .9s cubic-bezier(.2,.8,.2,1) backwards}.sky-strip .sc{stroke-dasharray:1;animation:sky-draw 1.6s ease-out backwards}@keyframes sky-bar{from{transform:scaleX(0)}}@keyframes sky-draw{from{stroke-dashoffset:1;fill-opacity:0}}@media (prefers-reduced-motion:reduce){.sky-strip *{animation:none!important}}</style>
<defs><linearGradient id="${id}e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${f.a}"/><stop offset=".5" stop-color="${f.b}"/><stop offset="1" stop-color="${f.a}"/></linearGradient><radialGradient id="${id}n"><stop offset="0" stop-color="${f.glow}" stop-opacity="${o.light ? 0.2 : 0.6}"/><stop offset="1" stop-color="${f.glow}" stop-opacity="0"/></radialGradient></defs>
<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="16" fill="${c.bg}" stroke="url(#${id}e)" stroke-width="3"/><circle cx="${CX}" cy="${CY}" r="112" fill="url(#${id}n)"/>
<g fill="none" stroke="${c.line}">${[33, 66, 100].map((v) => `<circle cx="${CX}" cy="${CY}" r="${(14 + (v / 100) * (R - 14)).toFixed(1)}" stroke-opacity="${v === 100 ? 0.55 : 0.2}"/>`).join("")}</g>
<polygon class="sc" points="${pts}" pathLength="1" fill="${c.line}" fill-opacity=".14" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>${stars}
<text x="270" y="50" class="sn">${esc(cut(d.name || d.login, 30))}</text><text x="270" y="76" class="ss">${esc(sub)}</text>${bars}<text x="${W - 40}" y="219" text-anchor="end" class="sg">Skyforge</text></svg>`;
}
/** Selo pequeno, da altura dos selos comuns de README. */
export function renderSeal(d: CardData, o: { lang?: CardLang; css?: string } = {}): string {
  const f = FINISH[d.tier.id], v = `${d.tier.name}, ${o.lang === "en" ? "level" : "nível"} ${d.level}`, w = Math.round(98 + [...v].length * 6.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sky-seal" viewBox="0 0 ${w} 28" width="${w}" height="28" role="img" aria-label="${esc(`Skyforge: ${v}`)}"><style>${o.css ?? ""}.sky-seal text{font:600 13px ${BODY};fill:#edf0ec}</style><rect width="${w}" height="28" rx="6" fill="#1b2022"/><rect x=".75" y=".75" width="${w - 1.5}" height="26.5" rx="5.5" fill="none" stroke="${f.b}" stroke-width="1.5"/><path d="M15 6Q15 14 23 14Q15 14 15 22Q15 14 7 14Q15 14 15 6Z" fill="${f.a}"/><text x="29" y="18.5">Skyforge</text><path d="M88 7v14" stroke="${f.b}" stroke-opacity=".6"/><text x="96" y="18.5" style="fill:${f.a}">${esc(v)}</text></svg>`;
}
export function altText(d: CardData, lang: CardLang = "pt"): string {
  const s = d.stars.filter((x) => x.score != null).map((x) => `${x.label} ${Math.round(x.score!)}`).join(", ");
  return `Skyforge. ${d.name}: ${d.tier.name}, ${lang === "en" ? "level" : "nível"} ${d.level}. ${s}`;
}
// Aponta para a versão atual do arquivo: o README não muda a cada commit do projeto citado.
const current = (u: string) => u.replace(/\/blob\/[0-9a-f]{40}\//, "/blob/HEAD/").replace(/#L\d+(-L\d+)?$/, "");
// O texto vai para o README de outra pessoa: nada vindo de nome de arquivo ou projeto pode virar marcação.
const md = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/([\\`*_{}[\]()#+!|~])/g, "\\$1");
const link = (u: string) => (/^https:\/\/github\.com\//.test(u) ? current(u).replace(/[()\s<>"]/g, (c) => `%${c.charCodeAt(0).toString(16)}`) : SITE);
const attr = (s: string) => esc(s).replace(/--/g, "&#45;&#45;");

export function readmeBlock(d: CardData, proofs: Proof[], pieces: Piece[], dir: string, lang: CardLang = "pt", about: string[] = []): string {
  const en = lang === "en", page = `${SITE}?u=${encodeURIComponent(d.login)}`, alt = attr(altText(d, lang)), out: string[] = [START];
  if (pieces.includes("strip")) out.push(`<a href="${page}"><picture><source media="(prefers-color-scheme: light)" srcset="./${dir}/strip-light.svg"><img src="./${dir}/strip.svg" alt="${alt}" width="100%"></picture></a>`);
  if (pieces.includes("card")) out.push(`<a href="${page}"><img src="./${dir}/card.svg" alt="${alt}" width="300"></a>`);
  if (pieces.includes("seal")) out.push(`<a href="${page}"><img src="./${dir}/seal.svg" alt="${attr(`Skyforge: ${d.tier.name}, ${en ? "level" : "nível"} ${d.level}`)}" height="28"></a>`);
  if (pieces.includes("text") && about.length) out.push(`${en ? "My projects are about" : "Meus projetos tratam de"} ${about.map(md).join(", ").replace(/, ([^,]*)$/, en ? " and $1" : " e $1")}.`);
  if (pieces.includes("text") && proofs.length) out.push(`### ${en ? "What my projects show" : "O que meus projetos mostram"}`, proofs.map((p) => `- **${md(p.skill)}**: ${p.items.map((i) => `${md(i.name.charAt(0).toLowerCase() + i.name.slice(1))} (${`[${md(i.project)}](${link(i.url)})`})`).join(", ")}`).join("\n"));
  out.push(`<sub>${en ? "Read from my public projects by" : "Lido dos meus projetos públicos pelo"} <a href="${page}">Skyforge</a>. ${en ? "Scores describe the projects, not the person." : "As notas falam dos projetos, não da pessoa."}</sub>`, END);
  return out.join("\n\n");
}
/** Troca só o que está entre as marcas. Sem marcas, acrescenta no fim. O resto do README não é tocado. */
export function placeBlock(readme: string, block: string): string {
  const i = readme.indexOf(START), j = readme.indexOf(END);
  if (i >= 0 && j > i) return readme.slice(0, i) + block + readme.slice(j + END.length);
  if (i >= 0 || j >= 0) throw new Error("O README tem só uma das marcas do Skyforge. Restaure as duas ou apague a que sobrou.");
  return `${readme.trimEnd()}${readme.trim() ? "\n\n" : ""}${block}\n`;
}
export const workflowFile = (pieces: Piece[], lang: CardLang) => `name: Skyforge
on:
  schedule:
    - cron: "17 6 * * 1"
  workflow_dispatch:
  push:
    paths: [".github/workflows/skyforge.yml"]
permissions:
  contents: write
jobs:
  readme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: sraphaz/sky-forge/.github/actions/readme@main
        with:
          show: ${pieces.join(",")}
          language: ${lang}
`;
