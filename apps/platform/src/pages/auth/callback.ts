import { createHash } from "node:crypto";
import type { APIRoute } from "astro";
import { signInAs, signOut } from "../../server/accounts.ts";
import { json } from "../../server/context.ts";
import { safeEqual, token } from "../../server/crypto.ts";
import { AppError, notFound } from "../../server/errors.ts";
import { GitHubClient } from "../../server/github.ts";
import { DAY } from "../../server/db.ts";
import { OAUTH, SESSION, cookieOpts, safePath } from "../../server/http.ts";
export const GET: APIRoute = async (c) => {
  const { ctx, sessionToken, viewer } = c.locals, gh = ctx.gh, q = c.url.searchParams;
  if (!(gh instanceof GitHubClient) || !gh.canSignIn) throw notFound();
  const saved = json<{ state?: string; verifier?: string; back?: string; link?: number }>(c.cookies.get(OAUTH)?.value, {});
  c.cookies.delete(OAUTH, { path: "/" });
  const bad = () => new AppError(400, "bad_state", "O login expirou ou veio de outra janela. Comece de novo.", "The sign-in expired or came from another window. Start again.");
  if (!saved.state || !saved.verifier || !safeEqual(saved.state, q.get("state") ?? "")) throw bad();
  // Voltando da instalação do App: installation_id na URL não é prova de nada. Um novo login confirma o que a pessoa pode ver.
  if (q.has("installation_id") && !q.has("code")) {
    const state = token(24), verifier = token(48);
    c.cookies.set(OAUTH, JSON.stringify({ state, verifier, link: saved.link, back: "/conta/repositorios" }), cookieOpts(c, 900));
    return c.redirect(gh.authorizeUrl(state, createHash("sha256").update(verifier).digest("base64url"), `${ctx.cfg.baseUrl}/auth/callback`), 302);
  }
  const code = q.get("code"); if (!code) throw bad();
  const r = await gh.exchange(code, saved.verifier, `${ctx.cfg.baseUrl}/auth/callback`);
  const accounts = new Map(r.installations.map((i) => [i.id, i.account]));
  if (saved.link && saved.link !== viewer?.userId) throw bad();
  const s = signInAs(ctx, r.user, r.repositories.map((x) => ({ installation: x.installation, account: accounts.get(x.installation) ?? x.repo.owner, repo: x.repo })), saved.link);
  signOut(ctx, sessionToken);
  c.cookies.set(SESSION, s.token, cookieOpts(c, (ctx.commercial.retention.session_days * DAY) / 1000));
  return c.redirect(safePath(saved.back, "/conta"), 303);
};
