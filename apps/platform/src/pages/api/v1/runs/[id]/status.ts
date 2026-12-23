import type { APIRoute } from "astro";
import { json } from "../../../../../server/context.ts";
import { getRun } from "../../../../../server/runs.ts";
export const GET: APIRoute = ({ params, locals: { ctx, viewer } }) => { const r = getRun(ctx, params.id!, viewer); return Response.json({ id: r.id, state: r.state, stage: r.stage, progress: json(r.progress, {}), attempts: r.attempts, cancel_requested: !!r.cancel_requested, created_at: r.created_at, finished_at: r.finished_at }); };
