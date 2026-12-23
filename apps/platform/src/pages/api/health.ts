import type { APIRoute } from "astro";
export const GET: APIRoute = ({ locals: { ctx } }) => { ctx.db.get("SELECT 1"); return Response.json({ ok: true, mode: ctx.cfg.mode, methodology: ctx.methodology.version }); };
