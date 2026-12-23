import { createSign } from "node:crypto";
import type { History, RepoFacts } from "@sky-forge/engine";
import type { Config } from "./config.ts";
import { now, type Db } from "./db.ts";
import { AppError } from "./errors.ts";

export const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
export const REPO_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}\/[\w.-]{1,100}$/i;
export interface GhUser { id: number; login: string; name: string | null; avatarUrl: string | null; bio: string | null }
export interface GhRepo extends Omit<RepoFacts, "history"> { id: number; owner: string; language: string | null; defaultBranch: string; sizeKb: number }
export interface ExternalWork { repository: string; mergedPulls: number; url: string }
export interface GitHubSource {
  user(login: string): Promise<GhUser>;
  repos(login: string): Promise<GhRepo[]>;
  repo(fullName: string, auth?: string): Promise<GhRepo>;
  head(fullName: string, branch: string, auth?: string): Promise<string>;
  history(fullName: string, deep: boolean, auth?: string): Promise<History>;
  external(login: string): Promise<ExternalWork[]>;
  tarball(fullName: string, sha: string, signal: AbortSignal, auth?: string): Promise<Buffer>;
}

/** Aceita login, URL de perfil ou de repositório. Nunca vira URL sem passar pelas expressões acima. */
export function parseTarget(input: string): { login: string; repo?: string } | null {
  const s = input.trim().replace(/^@/, "").replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/[?#].*$/, "").replace(/\.git$/, "").replace(/\/+$/, "");
  const [login, repo] = s.split("/");
  if (!login || !LOGIN_RE.test(login)) return null;
  if (!repo) return { login };
  return REPO_RE.test(`${login}/${repo}`) && !/^\.+$/.test(repo) ? { login, repo: `${login}/${repo}` } : null;
}

const API = "https://api.github.com";
const MAX_TARBALL = 60 * 1024 * 1024;
type Json = any;
export class GitHubClient implements GitHubSource {
  #db: Db; #cfg: Config["github"]; #fetch: typeof fetch;
  constructor(db: Db, cfg: Config["github"], fetchImpl: typeof fetch = fetch) { this.#db = db; this.#cfg = cfg; this.#fetch = fetchImpl; }

  async #req(path: string, auth?: string, init: RequestInit = {}): Promise<Response> {
    const key = auth ?? this.#cfg.token;
    const res = await this.#fetch(API + path, { signal: AbortSignal.timeout(20_000), ...init, headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "skyforge", ...(key ? { authorization: `Bearer ${key}` } : {}), ...init.headers } });
    if (res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")))) {
      const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000, after = Number(res.headers.get("retry-after")) * 1000;
      throw new RateLimited(after || Math.max(60_000, reset - Date.now() || 0));
    }
    if (res.status === 202) throw new GitHubPending(Math.max(60_000, Number(res.headers.get("retry-after")) * 1000 || 0));
    if (res.status === 404 || res.status === 451) throw new AppError(404, "github_not_found", "O GitHub não encontrou esse perfil ou repositório.", "GitHub could not find that profile or repository.");
    if (res.status === 403 || res.status === 401) throw new AppError(403, "github_denied", "O GitHub negou o acesso a esse recurso.", "GitHub denied access to that resource.");
    if (!res.ok && res.status !== 304 && res.status !== 409) throw new AppError(502, "github_error", `O GitHub respondeu com erro ${res.status}. Tente de novo em alguns minutos.`, `GitHub returned error ${res.status}. Try again in a few minutes.`);
    return res;
  }
  /** Cache com ETag só para dados públicos; resposta autenticada por instalação nunca é gravada. */
  async #json(path: string, auth?: string, ttlMs = 10 * 60_000): Promise<Json> {
    if (auth) return (await this.#req(path, auth)).json();
    const hit = this.#db.get("SELECT * FROM http_cache WHERE url = ?", path);
    if (hit && Date.now() - Date.parse(hit.fetched_at) < ttlMs) return JSON.parse(hit.body);
    const res = await this.#req(path, undefined, hit?.etag ? { headers: { "if-none-match": hit.etag } } : {});
    if (res.status === 304 && hit) { this.#db.run("UPDATE http_cache SET fetched_at = ? WHERE url = ?", now(), path); return JSON.parse(hit.body); }
    if (res.status === 409) return [];       // repositório vazio
    const body = await res.text();
    this.#db.run("INSERT INTO http_cache VALUES (?,?,?,?) ON CONFLICT(url) DO UPDATE SET etag=excluded.etag, body=excluded.body, fetched_at=excluded.fetched_at", path, res.headers.get("etag"), body || "[]", now());
    return JSON.parse(body || "[]");
  }
  async user(login: string): Promise<GhUser> {
    const u = await this.#json(`/users/${encodeURIComponent(login)}`);
    if (u.type === "Organization") throw new AppError(400, "is_org", "Esse endereço é de uma organização. Informe um perfil pessoal ou um repositório dela.", "That address belongs to an organization. Enter a personal profile or one of its repositories.");
    return { id: u.id, login: u.login, name: u.name, avatarUrl: u.avatar_url, bio: u.bio };
  }
  async repos(login: string): Promise<GhRepo[]> {
    const out: GhRepo[] = [];
    for (let page = 1; page <= 3; page++) {
      const list = await this.#json(`/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner&sort=pushed&page=${page}`);
      out.push(...list.map(toRepo));
      if (list.length < 100) break;
    }
    return out.filter((r) => !r.isPrivate);
  }
  async repo(fullName: string, auth?: string) { return toRepo(await this.#json(`/repos/${fullName}`, auth)); }
  async head(fullName: string, branch: string, auth?: string): Promise<string> {
    const c = await this.#json(`/repos/${fullName}/commits/${encodeURIComponent(branch)}`, auth, 60_000);
    if (!/^[0-9a-f]{40}$/.test(c?.sha ?? "")) throw new AppError(409, "empty_repo", "Esse repositório ainda não tem commits.", "That repository has no commits yet.");
    return c.sha;
  }
  async history(fullName: string, deep: boolean, auth?: string): Promise<History> {
    const h: History = {};
    const people = await this.#json(`/repos/${fullName}/contributors?per_page=100`, auth);
    h.contributors = (Array.isArray(people) ? people : []).map((c: Json) => ({ login: c.login, contributions: c.contributions, bot: c.type === "Bot" || /\[bot\]$/.test(c.login ?? "") }));
    if (!deep) return h;
    try {
    h.releases = (await this.#json(`/repos/${fullName}/releases?per_page=20`, auth)).map((r: Json) => ({ tag: String(r.tag_name).slice(0, 60), publishedAt: r.published_at, url: r.html_url }));
    const items: Json[] = await this.#json(`/repos/${fullName}/issues?state=all&per_page=100`, auth);
    const inside = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
    const outside = (l: Json[]) => [...new Set(l.filter((i) => !inside.has(i.author_association) && i.user?.type !== "Bot").map((i) => i.user?.login as string).filter(Boolean))];
    const issues = items.filter((i) => !i.pull_request), pulls = items.filter((i) => i.pull_request);
    h.issues = { open: issues.filter((i) => i.state === "open").length, closed: issues.filter((i) => i.state === "closed").length, externalAuthors: outside(issues), url: `https://github.com/${fullName}/issues?q=is%3Aissue` };
    h.pulls = { open: pulls.filter((i) => i.state === "open").length, merged: pulls.filter((i) => i.pull_request.merged_at).length, closedUnmerged: pulls.filter((i) => i.state === "closed" && !i.pull_request.merged_at).length, externalAuthors: outside(pulls), url: `https://github.com/${fullName}/pulls` };
    } catch (e) {
      // Sem permissão para issues ou pull requests: o que faltar vira evidência insuficiente, não falha.
      if (e instanceof RateLimited || !(e instanceof AppError) || e.status !== 403) throw e;
    }
    return h;
  }
  async external(login: string): Promise<ExternalWork[]> {
    const q = encodeURIComponent(`author:${login} type:pr is:merged is:public -user:${login}`);
    const r = await this.#json(`/search/issues?q=${q}&per_page=100`, undefined, 6 * 3_600_000);
    const by = new Map<string, number>();
    for (const i of r.items ?? []) { const name = String(i.repository_url).replace(`${API}/repos/`, ""); by.set(name, (by.get(name) ?? 0) + 1); }
    return [...by].map(([repository, mergedPulls]) => ({ repository, mergedPulls, url: `https://github.com/${repository}/pulls?q=${encodeURIComponent(`is:pr is:merged author:${login}`)}` })).sort((a, b) => b.mergedPulls - a.mergedPulls);
  }
  async tarball(fullName: string, sha: string, signal: AbortSignal, auth?: string): Promise<Buffer> {
    const res = await this.#req(`/repos/${fullName}/tarball/${sha}`, auth, { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) });
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += c.length;
      if (size > MAX_TARBALL) throw new AppError(413, "too_large", "Esse repositório passa do limite de 60 MB compactados.", "That repository exceeds the 60 MB compressed limit.");
      chunks.push(Buffer.from(c));
    }
    return Buffer.concat(chunks);
  }

  // ── GitHub App e OAuth ──────────────────────────────────────────
  get canSignIn() { return !!(this.#cfg.clientId && this.#cfg.clientSecret); }
  get canInstall() { return !!(this.canSignIn && this.#cfg.appId && this.#cfg.privateKey && this.#cfg.slug); }
  authorizeUrl(state: string, challenge: string, redirect: string) { return `https://github.com/login/oauth/authorize?${new URLSearchParams({ client_id: this.#cfg.clientId!, redirect_uri: redirect, state, code_challenge: challenge, code_challenge_method: "S256" })}`; }
  installUrl(state: string) { return `https://github.com/apps/${this.#cfg.slug}/installations/new?state=${encodeURIComponent(state)}`; }
  /** O token da pessoa é usado aqui e descartado: não é gravado em lugar nenhum. */
  async exchange(code: string, verifier: string, redirect: string): Promise<{ user: GhUser; installations: { id: number; account: string }[]; repositories: { installation: number; repo: GhRepo }[] }> {
    const res = await this.#fetch("https://github.com/login/oauth/access_token", { method: "POST", signal: AbortSignal.timeout(20_000), headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: this.#cfg.clientId, client_secret: this.#cfg.clientSecret, code, code_verifier: verifier, redirect_uri: redirect }) });
    const t = ((await res.json()) as Json).access_token as string | undefined;
    if (!t) throw new AppError(401, "oauth_failed", "O GitHub não confirmou o login. Tente entrar de novo.", "GitHub did not confirm the sign-in. Try again.");
    const u = await this.#json("/user", t);
    const user: GhUser = { id: u.id, login: u.login, name: u.name, avatarUrl: u.avatar_url, bio: u.bio };
    if (!this.canInstall) return { user, installations: [], repositories: [] };
    const inst = ((await this.#json("/user/installations?per_page=50", t)).installations ?? []).map((i: Json) => ({ id: i.id as number, account: i.account?.login as string }));
    const repositories: { installation: number; repo: GhRepo }[] = [];
    // Interseção entre o que a instalação permite e o que ESTA pessoa pode ver.
    for (const i of inst) for (const r of (await this.#json(`/user/installations/${i.id}/repositories?per_page=100`, t)).repositories ?? []) repositories.push({ installation: i.id, repo: toRepo(r) });
    return { user, installations: inst, repositories };
  }
  /** Token de uma hora, só leitura e restrito a um único repositório. */
  async installationToken(installation: number, repositoryId: number): Promise<string> {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const t = Math.floor(Date.now() / 1000);
    const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iat: t - 60, exp: t + 540, iss: this.#cfg.appId })}`;
    const jwt = `${head}.${createSign("RSA-SHA256").update(head).sign(this.#cfg.privateKey!, "base64url")}`;
    const res = await this.#req(`/app/installations/${installation}/access_tokens`, jwt, { method: "POST", body: JSON.stringify({ repository_ids: [repositoryId], permissions: { contents: "read", metadata: "read" } }) });
    return ((await res.json()) as Json).token;
  }
}
export class RateLimited extends AppError {
  waitMs: number;
  constructor(waitMs: number) { super(503, "rate_limited", `O limite de consultas ao GitHub foi atingido. Tente de novo em ${Math.ceil(waitMs / 60_000)} minutos.`, `The GitHub query limit was reached. Try again in ${Math.ceil(waitMs / 60_000)} minutes.`); this.waitMs = waitMs; }
}
export class GitHubPending extends AppError {
  waitMs: number;
  constructor(waitMs: number) { super(503, "github_pending", "O GitHub ainda está preparando as estatísticas desse repositório. Tente de novo em alguns minutos.", "GitHub is still preparing that repository's statistics. Try again in a few minutes."); this.waitMs = waitMs; }
}
function toRepo(r: Json): GhRepo {
  return { id: r.id, fullName: r.full_name, owner: r.owner.login, url: r.html_url, description: r.description, isPrivate: r.private, isFork: r.fork, archived: r.archived, stars: r.stargazers_count, licenseSpdx: r.license?.spdx_id ?? null, topics: r.topics ?? [], homepage: r.homepage || null, createdAt: r.created_at, pushedAt: r.pushed_at, language: r.language, defaultBranch: r.default_branch, sizeKb: r.size };
}
