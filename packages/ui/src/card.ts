/**
 * Carta celeste: o retrato de um portfólio. As sete competências são estrelas; a distância do centro é a nota
 * e o traçado entre elas forma uma constelação própria de cada pessoa. Função pura: serve ao site, ao
 * servidor (selo para README) e à exportação em imagem. Todo texto externo é escapado.
 */
export type CardLang = "pt" | "en";
export type TierId = "explorer" | "builder" | "integrator" | "architect" | "catalyst" | "guardian";
export interface CardStar { id: string; label: string; score: number | null; projects: number }
export interface CardData { login: string; name: string; avatar?: string | null; tier: { id: TierId; name: string }; level: number; preview: boolean; stars: CardStar[]; projects: number; evidence: number; method: string; demo?: boolean }
export interface CardOptions { lang?: CardLang; css?: string; id?: string; scores?: (number | null)[] }

/** Acabamento por estágio da trajetória. Vai do pó de estrela à nebulosa, sem ouro, prata e bronze. */
export const FINISH: Record<TierId, { a: string; b: string; glow: string; deep: string }> = {
  explorer: { a: "#a9bcc6", b: "#6f8792", glow: "#54707d", deep: "#20282c" },
  builder: { a: "#7fdcb9", b: "#3f9d7c", glow: "#2f7d63", deep: "#1c2b27" },
  integrator: { a: "#8fe3e0", b: "#3fa3b0", glow: "#2b7a8c", deep: "#1a2a30" },
  architect: { a: "#f2d696", b: "#c0954a", glow: "#8d6a2d", deep: "#2b261b" },
  catalyst: { a: "#e8b7f0", b: "#8f7be0", glow: "#6a55b8", deep: "#251f33" },
  guardian: { a: "#fdfaf0", b: "#b9d9d0", glow: "#8fb5ab", deep: "#26302e" },
};
export const esc = (s: unknown) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s);
const W = 420, H = 630, CX = 210, CY = 222, R = 114;
export const CARD = { width: W, height: H, cx: CX, cy: CY };
export const starAt = (i: number, n: number, score: number | null): [number, number] => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, d = 20 + ((score ?? 0) / 100) * (R - 20); return [CX + Math.cos(a) * d, CY + Math.sin(a) * d]; };
export const linePoints = (scores: (number | null)[]) => scores.map((s, i) => starAt(i, scores.length, s).map((v) => v.toFixed(1)).join(",")).join(" ");
function* noise(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); for (;;) { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; yield (h >>> 0) / 4294967296; } }
const spark = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

export function renderCard(d: CardData, o: CardOptions = {}): string {
  const en = o.lang === "en", f = FINISH[d.tier.id], id = esc(o.id ?? "c"), n = d.stars.length;
  const scores = o.scores ?? d.stars.map((s) => s.score), rnd = noise(d.login.toLowerCase()), r = () => rnd.next().value as number;
  const near = (x: number, y: number) => d.stars.some((_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), lx = CX + c * (R + 24) + (c > 0.25 ? 40 : c < -0.25 ? -40 : 0), ly = CY + Math.sin(a) * (R + 24); return Math.abs(x - lx) < 48 && Math.abs(y - ly) < 32; });
  const dust = Array.from({ length: 80 }, () => { const x = 24 + r() * (W - 48), y = 24 + r() * 410, s = 0.4 + r() * 1.1; return near(x, y) ? "" : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(2)}" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`; }).join("");
  const ticks = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * 2 * Math.PI, l = i % 6 ? 4 : 9, c = Math.cos(a), s = Math.sin(a); return `M${(CX + c * (R + 8)).toFixed(1)} ${(CY + s * (R + 8)).toFixed(1)}L${(CX + c * (R + 8 + l)).toFixed(1)} ${(CY + s * (R + 8 + l)).toFixed(1)}`; }).join("");
  const labels = d.stars.map((s, i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), sn = Math.sin(a), x = CX + c * (R + 24), y = CY + sn * (R + 24);
    return `<text x="${x.toFixed(1)}" y="${(y + (sn < -0.9 ? -10 : sn > 0.6 ? 10 : 0)).toFixed(1)}" text-anchor="${c > 0.25 ? "start" : c < -0.25 ? "end" : "middle"}" class="cl">${esc(s.label)}<tspan x="${x.toFixed(1)}" dy="15" class="cv" data-value="${i}">${scores[i] == null ? "·" : Math.round(scores[i]!)}</tspan></text>`;
  }).join("");
  const stars = d.stars.map((s, i) => { const [x, y] = starAt(i, n, scores[i] ?? null); const has = scores[i] != null; return `<g class="cs" data-star="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${has ? `<circle r="${9 + Math.min(3, s.projects) * 2}" fill="${f.a}" opacity=".16"/><path d="${spark(0, 0, 7 + Math.min(3, s.projects) * 1.6)}" fill="#fff"/>` : `<circle r="4" fill="none" stroke="${f.b}" stroke-dasharray="2 3"/>`}</g>`; }).join("");
  const initial = esc([...(d.name || d.login)][0]?.toUpperCase());
  const face = d.avatar ? `<image href="${esc(d.avatar)}" x="30" y="440" width="64" height="64" clip-path="url(#${id}f)" preserveAspectRatio="xMidYMid slice"/>` : `<circle cx="62" cy="472" r="32" fill="${f.glow}"/><text x="62" y="482" text-anchor="middle" class="cn" font-size="28">${initial}</text>`;
  const say = d.stars.filter((s) => s.score != null).map((s) => `${s.label} ${Math.round(s.score!)}`).join(", ");
  const stat = (x: number, v: string, l: string) => `<text x="${x}" y="560" class="cb">${esc(v)}</text><text x="${x}" y="578" class="ct">${esc(l)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sky-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`${d.name}. ${d.tier.name}, ${en ? "level" : "nível"} ${d.level}. ${say}`)}">
<style>${o.css ?? ""}
.sky-svg text{font-family:"Atkinson Hyperlegible Next Variable","Atkinson Hyperlegible Next",system-ui,sans-serif;fill:#edf0ec}.sky-svg .cn,.sky-svg .cb,.sky-svg .ch{font-family:"Familjen Grotesk Variable","Familjen Grotesk",system-ui,sans-serif;font-weight:600}.sky-svg .cl{font-size:12.5px;fill:#c3cbc8}.sky-svg .cv{font-size:15px;font-weight:700;fill:#fff}.sky-svg .cb{font-size:22px}.sky-svg .ct{font-size:12.5px;fill:#b4bdba}</style>
<defs><linearGradient id="${id}e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${f.a}"/><stop offset=".35" stop-color="${f.b}"/><stop offset=".6" stop-color="${f.a}"/><stop offset="1" stop-color="${f.b}"/></linearGradient><radialGradient id="${id}n" cx=".5" cy=".36" r=".62"><stop offset="0" stop-color="${f.glow}" stop-opacity=".75"/><stop offset=".55" stop-color="${f.deep}"/><stop offset="1" stop-color="#171b1d"/></radialGradient><clipPath id="${id}f"><circle cx="62" cy="472" r="32"/></clipPath></defs>
<rect width="${W}" height="${H}" rx="22" fill="url(#${id}e)"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="18" fill="#171b1d"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="18" fill="url(#${id}n)"/><rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="13" fill="none" stroke="${f.a}" stroke-opacity=".35"/>
<g fill="#fff">${dust}</g>
<g fill="none" stroke="${f.a}"><g stroke-opacity=".16">${[25, 50, 75].map((v) => `<circle cx="${CX}" cy="${CY}" r="${20 + (v / 100) * (R - 20)}"/>`).join("")}</g><circle cx="${CX}" cy="${CY}" r="${R}" stroke-opacity=".5"/><path class="cr" d="${ticks}" stroke-opacity=".55"/></g>
<polygon class="ca" points="${linePoints(scores)}" fill="${f.a}" fill-opacity=".13" stroke="${f.a}" stroke-width="1.6" stroke-linejoin="round" pathLength="1"/>${stars}${labels}
${face}<circle cx="62" cy="472" r="32" fill="none" stroke="url(#${id}e)" stroke-width="2.5"/>
<text x="110" y="467" class="cn" font-size="24">${esc(cut(d.name || d.login, 20))}</text><text x="110" y="489" class="ct" font-size="14">${esc(cut(d.login, 32))}</text>
<path d="M30 526H${W - 30}" stroke="${f.a}" stroke-opacity=".3"/>
${stat(30, d.tier.name, `${en ? "level" : "nível"} ${d.level}${d.preview ? (en ? ", preview" : ", prévia") : ""}`)}${stat(204, String(d.projects), en ? "projects read" : "projetos lidos")}${stat(304, String(d.evidence), en ? "evidence items" : "evidências")}
<text x="30" y="607" class="ch" font-size="13" fill="${f.a}">Skyforge</text><text x="${W - 30}" y="607" text-anchor="end" class="ct">${d.demo ? (en ? "Fictional example" : "Exemplo fictício") : esc(d.method)}</text>
</svg>`;
}
