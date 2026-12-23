import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { signInAs, viewer } from "../src/server/accounts.ts";
import { SandboxProvider, type BillingEvent } from "../src/server/billing.ts";
import type { Config } from "../src/server/config.ts";
import type { Ctx } from "../src/server/context.ts";
import { DEMO_PEOPLE, DemoGitHub } from "../src/server/demo.ts";
import { createContext } from "../src/server/runtime.ts";
import { Worker } from "../src/server/runs.ts";

process.env.SKY_DEMO_DELAY_MS = "0";
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const config = (o: Partial<Config> = {}): Config => ({ root: ROOT, mode: "demo", baseUrl: "http://localhost:4330", dbPath: ":memory:", dataKey: Buffer.alloc(32, 9), github: {}, google: {}, ai: {}, admins: new Set(["demo-caio"]), billing: "sandbox", ...o });
export function setup(over: Parameters<typeof createContext>[1] = {}) {
  const ctx = createContext(config(), over);
  const worker = new Worker(ctx);
  const gh = ctx.gh as DemoGitHub;
  const login = (name: string) => {
    const u = DEMO_PEOPLE.find((p) => p.login === name)!;
    const s = signInAs(ctx, u, gh.privateRepos(name).map((repo) => ({ installation: 77, account: name, repo })));
    return { token: s.token, get v() { return viewer(ctx, s.token)!; }, get acc() { return viewer(ctx, s.token)!.accounts[0]!.id; } };
  };
  return { ctx, worker, gh, login, repoId: (n: string) => ctx.db.get("SELECT id FROM repositories WHERE full_name = ?", n)!.id as number };
}
let n = 0;
export function pay(ctx: Ctx, orderId: string, type: BillingEvent["type"] = "payment.succeeded", over: Partial<BillingEvent> = {}) {
  const o = ctx.db.get("SELECT * FROM orders WHERE id = ?", orderId)!;
  const { body, signature } = (ctx.provider as SandboxProvider).sign({ id: `evt_${++n}`, type, orderId, amountCents: o.amount_cents, currency: o.currency, ...over });
  return ctx.billing.webhook(body, signature);
}
export const orderOf = (url: string) => url.split("/").at(-1)!;
