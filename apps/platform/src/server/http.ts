import type { APIContext } from "astro";
import { AppError } from "./errors.ts";

export const SESSION = "sky_session", FLASH = "sky_flash", OAUTH = "sky_oauth", GOOGLE = "sky_google";
/** Só caminhos internos: impede que um formulário mande a pessoa para outro site. */
export const safePath = (p: unknown, fallback = "/") => (typeof p === "string" && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : fallback);
export const cookieOpts = (c: { locals: App.Locals }, maxAge: number) => ({ path: "/", httpOnly: true, sameSite: "lax" as const, secure: c.locals.ctx.cfg.baseUrl.startsWith("https:"), maxAge });
export function flash(c: APIContext, kind: "ok" | "error", text: string) { c.cookies.set(FLASH, JSON.stringify({ kind, text: text.slice(0, 400) }), cookieOpts(c, 30)); }

const buckets = new Map<string, { n: number; at: number }>();
/** Janela fixa em memória; basta para um processo (ADR-0010). */
export function limit(c: APIContext, name: string, max: number, windowMs = 3_600_000) {
  let ip = "local"; try { ip = (c.locals.ctx.cfg.trustProxy && c.request.headers.get("x-real-ip")) || c.clientAddress; } catch { /* prerender */ }
  const k = `${name}:${c.locals.viewer?.userId ?? ip}`, t = Date.now(), b = buckets.get(k);
  if (buckets.size > 10_000) for (const [key, v] of buckets) if (t - v.at > windowMs) buckets.delete(key);
  if (!b || t - b.at > windowMs) { buckets.set(k, { n: 1, at: t }); return; }
  if (++b.n > max) throw new AppError(429, "too_many", "Muitas solicitações em pouco tempo. Tente de novo mais tarde.", "Too many requests in a short time. Try again later.");
}
