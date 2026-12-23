import { createHash } from "node:crypto";
import type { APIRoute } from "astro";
import { token } from "../../../server/crypto.ts";
import { notFound } from "../../../server/errors.ts";
import { GOOGLE, cookieOpts, safePath } from "../../../server/http.ts";
export const GET: APIRoute = (c) => {
  const { ctx, viewer } = c.locals;
  if (!ctx.google.ready) throw notFound();
  const state = token(24), verifier = token(48), nonce = token(24), back = safePath(c.url.searchParams.get("volta"), "/conta");
  // Com `conectar`, a identidade entra na conta aberta. O dono fica preso ao pedido para não ser trocado no caminho.
  c.cookies.set(GOOGLE, JSON.stringify({ state, verifier, nonce, back, link: c.url.searchParams.get("conectar") === "1" ? viewer?.userId : undefined }), cookieOpts(c, 900));
  return c.redirect(ctx.google.authorizeUrl(state, nonce, createHash("sha256").update(verifier).digest("base64url"), `${ctx.cfg.baseUrl}/auth/google/retorno`), 302);
};
