// SHA-256 síncrono para o navegador (Web Crypto só oferece a versão assíncrona). Conferido contra node:crypto em tests/browser.test.ts.
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{
  let n = 2, i = 0;
  const frac = (x: number) => ((x - Math.floor(x)) * 0x100000000) >>> 0;
  while (i < 64) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; } if (prime) { if (i < 8) H0[i] = frac(Math.sqrt(n)); K[i++] = frac(Math.cbrt(n)); } n++; }
}
const enc = new TextEncoder();
function digest(data: Uint8Array): Uint8Array {
  const len = data.length, buf = new Uint8Array(((len + 72) >> 6) << 6 || 64), dv = new DataView(buf.buffer), h = H0.slice(), w = new Uint32Array(64);
  buf.set(data); buf[len] = 0x80; dv.setUint32(buf.length - 8, Math.floor(len / 0x20000000)); dv.setUint32(buf.length - 4, (len << 3) >>> 0);
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < buf.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15]!, b = w[i - 2]!; w[i] = w[i - 16]! + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7]! + (r(b, 17) ^ r(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, k] = h as unknown as number[] as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, k].forEach((v, i) => { h[i] = (h[i]! + v) | 0; });
  }
  const out = new Uint8Array(32), od = new DataView(out.buffer);
  h.forEach((v, i) => od.setUint32(i * 4, v));
  return out;
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export function createHash(_: "sha256") {
  const parts: Uint8Array[] = [];
  const h = {
    update(d: string | Uint8Array) { parts.push(typeof d === "string" ? enc.encode(d) : d); return h; },
    digest(f?: "hex"): any { const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } const d = digest(all); return f ? hex(d) : d; },
  };
  return h;
}
export const randomBytes = (n: number) => { const b = crypto.getRandomValues(new Uint8Array(n)); return { toString: () => hex(b) }; };
