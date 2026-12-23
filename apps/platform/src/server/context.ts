import type { Commercial, Methodology, ModelProvider, Progression, VulnerabilitySource } from "@sky-forge/engine";
import type { Billing, BillingProvider } from "./billing.ts";
import type { Config } from "./config.ts";
import { now, type Db, type Row } from "./db.ts";
import type { GitHubSource } from "./github.ts";
import type { GoogleClient } from "./google.ts";

export interface Ctx {
  cfg: Config; db: Db; gh: GitHubSource; google: GoogleClient; billing: Billing; provider: BillingProvider; commercial: Commercial; methodology: Methodology; progression: Progression;
  model: ModelProvider | null; vulnerabilities: VulnerabilitySource | null;
}
export type Role = "owner" | "admin" | "member";
export interface Account { id: number; kind: "user" | "org"; name: string; slug: string; role: Role }
/** `login` é o do GitHub, e fica vazio em quem entrou só com o Google. */
export interface Viewer { userId: number; login: string; name: string | null; avatarUrl: string | null; accounts: Account[]; isAdmin: boolean }

/** O ator é um id interno, nunca nome ou e-mail. */
export function audit(db: Db, actor: string, action: string, target: string, outcome = "ok", detail?: string) {
  db.run("INSERT INTO audit_log (at, actor, action, target, outcome, detail) VALUES (?,?,?,?,?,?)", now(), actor, action, target, outcome, detail ?? null);
}
export const actorOf = (v: Viewer | null) => (!v ? "anon" : v.userId ? `user:${v.userId}` : "scheduler");
export const json = <T>(s: unknown, fallback: T): T => { try { return JSON.parse(String(s)) as T; } catch { return fallback; } };
export type { Row };
