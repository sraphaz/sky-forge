import type { APIRoute } from "astro";
import { notFound } from "../../../../../server/errors.ts";
import { getRun, reportOf } from "../../../../../server/runs.ts";
export const GET: APIRoute = ({ params, locals: { ctx, viewer } }) => { const r = getRun(ctx, params.id!, viewer), a = reportOf(ctx, r); if (!a) throw notFound(); return Response.json({ demonstration: ctx.cfg.mode === "demo", id: r.id, report_hash: r.report_hash, report: a }); };
