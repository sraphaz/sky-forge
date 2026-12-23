import type { APIRoute } from "astro";
import { AppError, invalid } from "../server/errors.ts";
import { parseTarget } from "../server/github.ts";
import { flash, limit } from "../server/http.ts";
import { indexProfile, upsertRepo } from "../server/portfolio.ts";

export const GET: APIRoute = async (c) => {
  try {
    const target = parseTarget(c.url.searchParams.get("q") ?? "");
    if (!target) throw invalid("Informe um perfil como github.com/nome ou um repositório como nome/projeto.", "Enter a profile like github.com/name or a repository like name/project.");
    limit(c, "search", 30);
    if (target.repo) {
      const repo = await c.locals.ctx.gh.repo(target.repo);
      upsertRepo(c.locals.ctx, repo);
      return c.redirect(`/r/${repo.fullName}`, 303);
    }
    const login = await indexProfile(c.locals.ctx, target.login, c.locals.viewer);
    return c.redirect(`/p/${login}`, 303);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    flash(c, "error", c.locals.t(e.message, e.en));
    return c.redirect("/", 303);
  }
};
