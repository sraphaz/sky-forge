import type { APIRoute } from "astro";
export const GET: APIRoute = ({ locals: { ctx } }) => Response.json(ctx.methodology);
