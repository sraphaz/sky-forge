import type { APIRoute } from "astro";
import { AppError, invalid } from "../server/errors.ts";
import { parseTarget } from "../server/github.ts";
import { flash, limit } from "../server/http.ts";
import { indexProfile, indexRepository } from "../server/portfolio.ts";

export const GET: APIRoute = async (c) => {
  try {
    const target = parseTarget(c.url.searchParams.get("q") ?? "");
    if (!target) throw invalid("Informe um perfil como github.com/nome ou um repositório como nome/projeto.", "Enter a profile like github.com/name or a repository like name/project.");
    limit(c, "search", 30);
    try {
      const login = await indexProfile(c.locals.ctx, target.login, c.locals.viewer);
      return c.redirect(target.repo ? `/r/${target.repo}` : `/p/${login}`, 303);
    } catch (e) {
      if (!target.repo || !(e instanceof AppError) || e.code !== "is_org") throw e;
      return c.redirect(`/r/${await indexRepository(c.locals.ctx, target.repo, c.locals.viewer)}`, 303);
    }
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    flash(c, "error", c.locals.t(e.message, e.en));
    return c.redirect("/", 303);
  }
};
