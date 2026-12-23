import type { APIRoute } from "astro";
import { renderCard } from "../../../../../../packages/ui/src/card.ts";
import { cardOf } from "../../../lib/card.ts";
import { notFound } from "../../../server/errors.ts";
import { profile } from "../../../server/portfolio.ts";
/** Carta para README e páginas externas. Sem retrato: imagens externas não carregam dentro de <img>. */
export const GET: APIRoute = ({ params, url, locals: { ctx } }) => {
  const lang = url.searchParams.get("lang") === "en" ? "en" : "pt", card = cardOf(profile(ctx, params.login!, null), ctx, lang, false);
  if (!card) throw notFound();
  return new Response(renderCard(card, { lang }), { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
};
