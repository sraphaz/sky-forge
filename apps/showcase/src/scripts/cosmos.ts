/** Fundo do site: um plano de espirais e órbitas visto em perspectiva.
 *  Perto é maior e mais claro, longe é menor e mais apagado. Rolar a página inclina e afasta o plano. */
type P3 = [x: number, y: number, z: number];
const TAU = Math.PI * 2, GOLD = Math.log((1 + Math.sqrt(5)) / 2) / (Math.PI / 2); // crescimento da espiral áurea
const FOCAL = 2.1, DIM = 5;

// Sorteio fixo: o céu é o mesmo em toda página.
let seed = 20261223;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const arm = (t: number) => 0.055 * Math.exp(GOLD * t);

const ARMS = [0, 1, 2, 3].map((k) => Array.from({ length: 130 }, (_, i) => { const t = i / 129 * 11.2; return [arm(t), t + k * TAU / 4] as const; }));
const ORBITS = [0.34, 0.5, 0.7, 0.95, 1.25, 1.62].map((r, i) => ({ r, lean: (rnd() - 0.5) * 0.34, node: rnd() * TAU, speed: 0.11 / Math.pow(r, 1.5) * (i % 2 ? 0.8 : 1), at: rnd() * TAU, gold: i === 2 || i === 5, size: 1.6 + rnd() * 2.2 }));
const DUST = Array.from({ length: 460 }, () => { const t = 2 + rnd() * 9.4, spread = (rnd() + rnd() - 1) * 0.2; return { r: arm(t) * (1 + spread), a: t + Math.floor(rnd() * 4) * TAU / 4 + spread, h: (rnd() - 0.5) * 0.06, s: 0.5 + rnd() * 1.1, gold: rnd() < 0.24 }; });
const NEAR = Array.from({ length: 7 }, () => ({ x: 0.45 + rnd() * 0.6, y: rnd(), r: 26 + rnd() * 60, gold: rnd() < 0.4 }));
const STARS = Array.from({ length: 190 }, () => ({ x: rnd(), y: rnd(), d: 0.12 + rnd() ** 2 * 0.88, s: 0.4 + rnd() * 0.9 }));

export function initCosmos(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), root = document.documentElement;
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, clock = 40, scroll = scrollY, px = 0, py = 0, tx = 0, ty = 0, moved = 0;

  // As cores são as do site: mudou o tema ou o token, mudou o fundo.
  let jade = "", gold = "", ink = "";
  const palette = () => { const css = getComputedStyle(canvas), rgb = (name: string) => { const h = css.getPropertyValue(name).trim().slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(); }; jade = rgb("--acc2"); gold = rgb("--acc1"); ink = rgb("--text"); };

  const draw = () => {
    const light = root.getAttribute("data-mk-theme") === "light";
    const wide = W > 900, down = still.matches ? 0 : scroll / H, top = Math.max(0, 1 - down), power = (light ? 0.85 : 1) * (wide ? 1.25 : 0.95) * (0.5 + 0.5 * top);
    const scale = (wide ? Math.min(W * 0.52, H * 0.95) : H * 0.5) * (1 + down * 0.05), cx = W * (wide ? 0.79 : 0.86) + px * 26, cy = H * (wide ? 0.47 : 0.4) + py * 18 - Math.min(down, 6) * H * 0.035;
    const tilt = 1.12 - Math.min(down, 5) * 0.09 + py * 0.05, roll = -0.42 + Math.min(down, 5) * 0.06 + px * 0.04, spin = clock * 0.018 + down * 0.16;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    /** Do plano para a tela. O terceiro valor é a proximidade, de 0 (longe) a 1 (perto). */
    const project = (x: number, y: number, h: number): P3 => { const y1 = y * ct - h * st, z = y * st + h * ct, k = FOCAL / (FOCAL - z); return [cx + (x * cr - y1 * sr) * k * scale, cy + (x * sr + y1 * cr) * k * scale, Math.min(1, Math.max(0, (z + 1.5) / 3))]; };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineCap = "round";

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 0.95); glow.addColorStop(0, `rgba(${gold},${0.13 * power})`); glow.addColorStop(0.3, `rgba(${jade},${0.08 * power})`); glow.addColorStop(1, `rgba(${jade},0)`); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    for (const s of STARS) { // cada estrela anda conforme a distância
      const y = ((s.y * H * 1.2 - (still.matches ? 0 : scroll) * s.d * 0.22) % (H * 1.2) + H * 1.2) % (H * 1.2) - H * 0.1;
      ctx.fillStyle = `rgba(${ink},${(0.12 + s.d * 0.42) * (light ? 0.6 : 1)})`; ctx.beginPath(); ctx.arc(s.x * W + px * s.d * 22, y + py * s.d * 14, s.s * (0.5 + s.d), 0, TAU); ctx.fill();
    }

    for (const n of NEAR) { // desfocadas, quase encostadas na câmera: passam mais depressa
      const span = H * 1.5, y = ((n.y * span - (still.matches ? 0 : scroll) * 0.5) % span + span) % span - H * 0.25, x = n.x * W + px * 70, g = ctx.createRadialGradient(x, y, 0, x, y, n.r), c = n.gold ? gold : jade; g.addColorStop(0, `rgba(${c},${0.1 * power})`); g.addColorStop(0.7, `rgba(${c},${0.055 * power})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
    }

    // Linhas agrupadas por distância: poucos traços por quadro
    const path = (pts: P3[], color: string, alpha: number, width: number) => {
      for (let b = 0; b < DIM; b++) { ctx.beginPath(); let any = false; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]!, q = pts[i]!; if (Math.min(DIM - 1, Math.floor(q[2] * DIM)) !== b) continue; ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); any = true; } if (!any) continue; const near = (b + 0.5) / DIM; ctx.strokeStyle = `rgba(${color},${Math.min(0.42, alpha * (0.25 + near * 1.1) * power).toFixed(3)})`; ctx.lineWidth = width * (0.45 + near * 1.3); ctx.stroke(); }
    };
    ARMS.forEach((a, k) => path(a.map(([r, t]) => project(r * Math.cos(t + spin), r * Math.sin(t + spin), 0)), k % 2 ? gold : jade, 0.36, 1.3));

    for (const d of DUST) { const [x, y, n] = project(d.r * Math.cos(d.a + spin), d.r * Math.sin(d.a + spin), d.h); if (x < -5 || x > W + 5 || y < -5 || y > H + 5) continue; const s = d.s * (0.5 + n * 1.5); ctx.fillStyle = `rgba(${d.gold ? gold : jade},${((0.16 + n * 0.5) * power).toFixed(3)})`; ctx.fillRect(x - s / 2, y - s / 2, s, s); }

    for (const o of ORBITS) {
      const cn = Math.cos(o.node), sn = Math.sin(o.node), at = (a: number): P3 => { const u = o.r * Math.cos(a), v = o.r * Math.sin(a), l = v * Math.cos(o.lean); return project(u * cn - l * sn, u * sn + l * cn, v * Math.sin(o.lean)); }, color = o.gold ? gold : jade;
      path(Array.from({ length: 97 }, (_, i) => at(i / 96 * TAU)), color, 0.22, 0.95);
      const now = o.at + clock * o.speed; path(Array.from({ length: 15 }, (_, i) => at(now - 0.5 + i / 14 * 0.5)), color, 0.55, 1.5);
      const [x, y, n] = at(now), r = o.size * (0.55 + n * 1.5), halo = ctx.createRadialGradient(x, y, 0, x, y, r * 5); halo.addColorStop(0, `rgba(${color},${0.42 * power})`); halo.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 5, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(${color},${(0.5 + n * 0.5) * Math.max(power, 0.6)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  };

  const frame = (now: number) => {
    raf = 0; const dt = now - last;
    if (dt > 31) { last = now; clock += Math.min(dt, 60) / 1000; scroll += (scrollY - scroll) * 0.16; px += (tx - px) * 0.06; py += (ty - py) * 0.06; draw(); }
    // Fora do topo, só se move enquanto a pessoa rola: quem lê não gasta bateria nem perde o foco.
    if (scrollY < H * 1.1 || now - moved < 900) wake();
  };
  const wake = () => { if (!raf && !still.matches && !document.hidden) raf = requestAnimationFrame(frame); };
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w === W && Math.abs(h - H) < 2) return; W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 1.75); canvas.width = W * dpr; canvas.height = H * dpr; draw(); wake(); };

  palette(); size(); addEventListener("resize", size);
  addEventListener("scroll", () => { moved = performance.now(); wake(); }, { passive: true });
  if (matchMedia("(hover: hover)").matches) addEventListener("pointermove", (e) => { tx = e.clientX / W - 0.5; ty = e.clientY / H - 0.5; }, { passive: true });
  document.addEventListener("visibilitychange", wake); still.addEventListener("change", () => { cancelAnimationFrame(raf); raf = 0; draw(); wake(); });
  new MutationObserver(() => { palette(); draw(); }).observe(root, { attributes: true, attributeFilter: ["data-mk-theme"] });
}
