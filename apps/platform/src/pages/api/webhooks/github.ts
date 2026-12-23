import type { APIRoute } from "astro";
import { installationRemoved } from "../../../server/accounts.ts";
import { hmac, safeEqual } from "../../../server/crypto.ts";
import { AppError, notFound } from "../../../server/errors.ts";
import { withdraw } from "../../../server/portfolio.ts";
export const POST: APIRoute = async ({ request, locals: { ctx } }) => {
  const secret = ctx.cfg.github.webhookSecret; if (!secret) throw notFound();
  const raw = await request.text(), sig = request.headers.get("x-hub-signature-256") ?? "";
  if (!safeEqual(sig, `sha256=${hmac(secret, raw)}`)) throw new AppError(401, "bad_signature", "Assinatura inválida.", "Invalid signature.");
  const e = request.headers.get("x-github-event"), b = JSON.parse(raw), id = b.installation?.id;
  if (e === "installation" && ["deleted", "suspend"].includes(b.action)) installationRemoved(ctx, id);
  else if (e === "installation_repositories" && b.action === "removed") installationRemoved(ctx, id, b.repositories_removed.map((r: { id: number }) => r.id));
  // Repositório fechado ou apagado: sai do ar na hora, sem esperar a conferência diária.
  else if (e === "repository" && ["privatized", "deleted"].includes(b.action)) { const r = ctx.db.get("SELECT id FROM repositories WHERE github_id = ?", b.repository?.id ?? 0); if (r) withdraw(ctx, r.id); }
  return new Response(null, { status: 204 });
};
