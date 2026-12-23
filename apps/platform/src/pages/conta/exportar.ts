import type { APIRoute } from "astro";
import { exportData } from "../../server/accounts.ts";
import { signIn } from "../../server/errors.ts";
export const GET: APIRoute = ({ locals: { ctx, viewer } }) => { if (!viewer) throw signIn(); return new Response(JSON.stringify(exportData(ctx, viewer), null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="skyforge-meus-dados.json"' } }); };
