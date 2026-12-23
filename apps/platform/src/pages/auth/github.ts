import { createHash } from "node:crypto";
import type { APIRoute } from "astro";
import { token } from "../../server/crypto.ts";
import { notFound, signIn } from "../../server/errors.ts";
import { GitHubClient } from "../../server/github.ts";
import { OAUTH, cookieOpts, safePath } from "../../server/http.ts";
/** Login (padrão) ou instalação do App para escolher repositórios (?instalar=1). */
export const GET: APIRoute = (c) => {
  const { ctx, viewer } = c.locals, gh = ctx.gh;
  if (!(gh instanceof GitHubClient) || !gh.canSignIn) throw notFound();
  const install = c.url.searchParams.get("instalar") === "1";
  if (install && (!viewer || !gh.canInstall)) throw viewer ? notFound() : signIn();
  // Instalar também conecta: sem isso, quem entrou com o Google acabaria em uma segunda conta.
  const state = token(24), verifier = token(48);
  c.cookies.set(OAUTH, JSON.stringify({ state, verifier, link: install || c.url.searchParams.get("conectar") === "1" ? viewer?.userId : undefined, back: safePath(c.url.searchParams.get("volta"), "/conta") }), cookieOpts(c, 900));
  return c.redirect(install ? gh.installUrl(state) : gh.authorizeUrl(state, createHash("sha256").update(verifier).digest("base64url"), `${ctx.cfg.baseUrl}/auth/callback`), 302);
};
