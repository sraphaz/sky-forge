import type { APIRoute } from "astro";
import { signInWithGoogle, signOut } from "../../../server/accounts.ts";
import { json } from "../../../server/context.ts";
import { safeEqual } from "../../../server/crypto.ts";
import { DAY } from "../../../server/db.ts";
import { AppError, notFound } from "../../../server/errors.ts";
import { GOOGLE, SESSION, cookieOpts, flash, safePath } from "../../../server/http.ts";
export const GET: APIRoute = async (c) => {
  const { ctx, viewer, sessionToken } = c.locals, q = c.url.searchParams;
  if (!ctx.google.ready) throw notFound();
  const saved = json<{ state?: string; verifier?: string; nonce?: string; back?: string; link?: number }>(c.cookies.get(GOOGLE)?.value, {});
  c.cookies.delete(GOOGLE, { path: "/" });
  const code = q.get("code");
  if (q.get("error") === "access_denied") return c.redirect("/entrar", 303);
  if (!code || !saved.state || !saved.verifier || !saved.nonce || !safeEqual(saved.state, q.get("state") ?? "")) throw new AppError(400, "bad_state", "O login expirou ou veio de outra janela. Comece de novo.", "The sign-in expired or came from another window. Start again.");
  if (saved.link && saved.link !== viewer?.userId) throw new AppError(400, "bad_state", "A conta aberta mudou no meio do caminho. Comece de novo.", "The open account changed along the way. Start again.");
  const u = await ctx.google.exchange(code, saved.verifier, saved.nonce, `${ctx.cfg.baseUrl}/auth/google/retorno`);
  const s = signInWithGoogle(ctx, u, saved.link);
  if (saved.link) { flash(c, "ok", c.locals.t("Google conectado.", "Google connected.")); return c.redirect("/conta", 303); }
  signOut(ctx, sessionToken);
  c.cookies.set(SESSION, s.token, cookieOpts(c, (ctx.commercial.retention.session_days * DAY) / 1000));
  return c.redirect(safePath(saved.back, "/conta"), 303);
};
