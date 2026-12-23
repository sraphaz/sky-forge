import type { APIRoute } from "astro";
export const POST: APIRoute = async ({ request, locals: { ctx } }) => Response.json({ result: ctx.billing.webhook(await request.text(), request.headers.get("x-skyforge-signature")) });
