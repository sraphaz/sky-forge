import { defineMiddleware } from "astro:middleware";
import { viewer } from "./server/accounts.ts";
import { AppError } from "./server/errors.ts";
import { FLASH, SESSION } from "./server/http.ts";
import { runtime } from "./server/runtime.ts";

/** Sec-Fetch-Site é definido pelo navegador e não pode ser forjado por uma página; Origin cobre navegadores antigos. */
const sameSite = (r: Request, base: string) => { const site = r.headers.get("sec-fetch-site"); return site ? site === "same-origin" : r.headers.get("origin") === new URL(base).origin; };

export const onRequest = defineMiddleware(async (c, next) => {
  const { ctx } = runtime();
  const l = c.locals;
  l.ctx = ctx;
  l.sessionToken = c.cookies.get(SESSION)?.value;
  l.viewer = viewer(ctx, l.sessionToken);
  const wanted = c.url.searchParams.get("lang");
  if (wanted === "pt" || wanted === "en") c.cookies.set("sky_lang", wanted, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  l.lang = wanted === "pt" || wanted === "en" ? wanted : c.cookies.get("sky_lang")?.value === "en" ? "en" : c.cookies.has("sky_lang") ? "pt" : /^en\b/i.test(c.request.headers.get("accept-language") ?? "") ? "en" : "pt";
  l.t = (pt, en) => (l.lang === "en" ? en : pt);
  l.flash = null;
  const f = c.cookies.get(FLASH)?.value;
  if (f && c.request.method === "GET") { try { l.flash = JSON.parse(f); } catch { /* cookie adulterado: ignora */ } c.cookies.delete(FLASH, { path: "/" }); }

  let res: Response;
  try {
    // Webhooks se autenticam por assinatura; todo o resto que altera estado precisa vir do próprio site.
    if (!["GET", "HEAD", "OPTIONS"].includes(c.request.method) && !c.url.pathname.startsWith("/api/webhooks/") && !sameSite(c.request, ctx.cfg.baseUrl)) throw new AppError(403, "cross_site", "Esse envio não partiu do Skyforge. Abra a página de novo e repita.", "That request did not come from Skyforge. Reopen the page and try again.");
    res = await next();
  } catch (e) {
    if (!(e instanceof AppError)) { console.error(`[${c.request.method} ${c.url.pathname}]`, e); }
    const err = e instanceof AppError ? e : new AppError(500, "internal", "Algo falhou do nosso lado. Tente de novo em instantes.", "Something failed on our side. Try again shortly.");
    if (c.url.pathname.startsWith("/api/")) res = Response.json({ error: { code: err.code, message: l.t(err.message, err.en) } }, { status: err.status });
    else { l.flash = { kind: "error", text: l.t(err.message, err.en) }; res = await c.rewrite(`/erro?s=${err.status}`); res = new Response(res.body, { status: err.status, headers: res.headers }); }
  }
  const h = res.headers;
  h.set("content-security-policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://avatars.githubusercontent.com data:; font-src 'self'; connect-src 'self'; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "strict-origin-when-cross-origin");
  h.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  if (ctx.cfg.baseUrl.startsWith("https:")) h.set("strict-transport-security", "max-age=31536000");
  if (!c.url.pathname.startsWith("/_astro/")) h.set("cache-control", "private, no-store");
  return res;
});
