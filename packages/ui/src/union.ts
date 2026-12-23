import { esc } from "./card.ts";
/** Dois céus sobrepostos: linha cheia e tracejada para cada perfil, e a área que os dois cobrem juntos. */
export interface UnionStar { label: string; scores: [number | null, number | null]; who: string; holder: 0 | 1 | "both" | null }
const W = 760, H = 560, CX = 380, CY = 280, R = 176;
export function renderUnion(names: [string, string], stars: UnionStar[], alt: string, id = "u"): string {
  const n = stars.length, at = (i: number, s: number | null) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, d = 24 + ((s ?? 0) / 100) * (R - 24); return [CX + Math.cos(a) * d, CY + Math.sin(a) * d] as const; };
  const pts = (k: 0 | 1) => stars.map((s, i) => at(i, s.scores[k]).map((v) => v.toFixed(1)).join(",")).join(" ");
  const fill = (k: 0 | 1) => stars.every((s) => s.scores[k] != null) ? `<polygon points="${pts(k)}"/>` : "";
  const lines = (k: 0 | 1, dash = false) => stars.map((s, i) => {
    const a = s.scores[k], b = stars[(i + 1) % n]!.scores[k];
    if (a == null || b == null) return "";
    const [x1, y1] = at(i, a), [x2, y2] = at((i + 1) % n, b);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#fff" stroke-width="2"${dash ? ' stroke-dasharray="7 6"' : ""} stroke-linecap="round"/>`;
  }).join("");
  const dots = (k: 0 | 1) => stars.map((s, i) => { if (s.scores[k] == null) return ""; const [x, y] = at(i, s.scores[k]); return k ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#1b2022" stroke="#fff" stroke-width="2"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="#fff"/>`; }).join("");
  const labels = stars.map((s, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2, c = Math.cos(a), x = CX + c * (R + 30), y = CY + Math.sin(a) * (R + 34); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${c > 0.25 ? "start" : c < -0.25 ? "end" : "middle"}"><tspan class="ul">${esc(s.label)}</tspan><tspan class="uw" x="${x.toFixed(1)}" dy="1.25em">${esc([...s.who].length > 16 ? [...s.who].slice(0, 15).join("") + "…" : s.who)}</tspan></text>`; }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sky-union" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}"><defs><radialGradient id="${id}g"><stop offset="0" stop-color="#2f7d63" stop-opacity=".55"/><stop offset="1" stop-color="#2f7d63" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" rx="22" fill="#1a1f21"/><circle class="uf" cx="${CX}" cy="${CY}" r="250" fill="url(#${id}g)"/>
<g fill="none" stroke="#7fdcb9">${[25, 50, 75, 100].map((v) => `<circle cx="${CX}" cy="${CY}" r="${24 + (v / 100) * (R - 24)}" stroke-opacity="${v === 100 ? 0.5 : 0.16}"/>`).join("")}</g>
<g class="uf" fill="#5bd0a5" fill-opacity=".2">${fill(0)}${fill(1)}</g>
<g class="ua">${lines(0)}${dots(0)}</g>
<g class="ub">${lines(1, true)}${dots(1)}</g><g class="uf">${labels}</g></svg>
<p class="union-key"><span><svg width="34" height="12" aria-hidden="true"><path d="M0 6h34" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="6" r="4.5" fill="currentColor"/></svg>${esc(names[0])}</span><span><svg width="34" height="12" aria-hidden="true"><path d="M0 6h34" stroke="currentColor" stroke-width="2" stroke-dasharray="6 5"/><circle cx="17" cy="6" r="4" fill="#1b2022" stroke="currentColor" stroke-width="2"/></svg>${esc(names[1])}</span></p>`;
}
