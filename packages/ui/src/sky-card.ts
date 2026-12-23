import { CARD, linePoints, renderCard, starAt, type CardData, type CardLang } from "./card.ts";
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => 1 - (1 - t) ** 4;

/** Carta viva: as estrelas viajam até a nova posição quando chega um projeto, e a carta inclina com o ponteiro. */
export class SkyCard {
  el: HTMLElement; #data: CardData; #shown: number[]; #raf = 0; #id = `k${Math.random().toString(36).slice(2, 8)}`;
  #lang: CardLang;
  constructor(el: HTMLElement, data: CardData, from = 0, lang: CardLang = "pt") { this.el = el; this.#lang = lang; this.#data = data; this.#shown = data.stars.map(() => from); this.#paint(); this.#tilt(); }
  get data() { return this.#data; }
  #paint() { const stage = this.el.querySelector(".sky-face") ?? this.el; stage.innerHTML = renderCard(this.#data, { id: this.#id, lang: this.#lang, scores: this.#data.stars.map((s, i) => (s.score == null ? null : this.#shown[i]!)) }); }
  update(data: CardData, ms = 1100): Promise<void> {
    const from = [...this.#shown], to = data.stars.map((s) => s.score ?? 0);
    this.#data = data; this.#paint(); cancelAnimationFrame(this.#raf);
    if (calm()) { this.#shown = to; this.#paint(); return Promise.resolve(); }
    const line = this.el.querySelector<SVGPolygonElement>(".ca")!, stars = [...this.el.querySelectorAll<SVGGElement>("[data-star]")], values = [...this.el.querySelectorAll<SVGTSpanElement>("[data-value]")], t0 = performance.now();
    return new Promise((done) => {
      const step = (t: number) => {
        let live = false;
        this.#shown = to.map((v, i) => { const p = Math.max(0, Math.min(1, (t - t0 - i * 70) / ms)); if (p < 1) live = true; return from[i]! + (v - from[i]!) * ease(p); });
        line.setAttribute("points", linePoints(this.#shown));
        stars.forEach((g, i) => { const [x, y] = starAt(i, to.length, this.#shown[i]!); g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`); });
        values.forEach((v, i) => { if (data.stars[i]!.score != null) v.textContent = String(Math.round(this.#shown[i]!)); });
        if (live) this.#raf = requestAnimationFrame(step); else done();
      };
      this.#raf = requestAnimationFrame(step);
    });
  }
  #tilt() {
    if (calm() || !matchMedia("(hover: hover)").matches) return;
    this.el.addEventListener("pointermove", (e) => { const b = this.el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; this.el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`); this.el.style.setProperty("--ry", `${(x - 0.5) * 18}deg`); this.el.style.setProperty("--px", `${x * 100}%`); this.el.style.setProperty("--py", `${y * 100}%`); this.el.classList.add("held"); });
    this.el.addEventListener("pointerleave", () => { this.el.classList.remove("held"); this.el.style.setProperty("--rx", "0deg"); this.el.style.setProperty("--ry", "0deg"); });
  }
}
const asData = async (u: string) => { const b = await (await fetch(u)).blob(); return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b); }); };
/** Imagem 3x com fontes e retrato embutidos; nada sai do navegador. */
export async function cardPng(d: CardData, fonts: { display: string; text: string }): Promise<Blob> {
  const [a, b] = await Promise.all([asData(fonts.display), asData(fonts.text)]);
  const css = `@font-face{font-family:"Familjen Grotesk Variable";src:url(${a});font-weight:400 700}@font-face{font-family:"Atkinson Hyperlegible Next Variable";src:url(${b});font-weight:200 800}`;
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderCard(d, { css }))}`; await img.decode();
  const c = document.createElement("canvas"); c.width = CARD.width * 3; c.height = CARD.height * 3; c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("canvas"))), "image/png"));
}
export async function portrait(url: string): Promise<string | null> { try { return await asData(`${url}${url.includes("?") ? "&" : "?"}s=160`); } catch { return null; } }
