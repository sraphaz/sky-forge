import { TEXT_EXT, TEXT_NAME, VENDORED, type FileEntry, type RepoFacts } from "../snapshot.ts";
import { TEST_PATH } from "../project.ts";

/** Erro com texto pronto para a pessoa. */
export class UserError extends Error { kind: "limit" | "missing" | "org" | "net" | "empty"; constructor(kind: UserError["kind"], message: string) { super(message); this.kind = kind; } }
export interface BrowserRepo { facts: RepoFacts; branch: string; sizeKb: number; language: string | null }
type Json = any;
const API = "https://api.github.com";
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
export function parseLogin(s: string): string | null {
  const l = s.trim().replace(/^@/, "").replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").split(/[/?#]/)[0] ?? "";
  return LOGIN.test(l) ? l : null;
}
/** No navegador não há token. Na ação do GitHub, usa o que o próprio GitHub entrega para aquela execução. */
let auth: Record<string, string> = {};
export const useToken = (t?: string) => { auth = t ? { authorization: `Bearer ${t}` } : {}; };
async function api(path: string): Promise<Json> {
  let r: Response;
  try { r = await fetch(API + path, { headers: { accept: "application/vnd.github+json", ...auth } }); } catch { throw new UserError("net", "Não foi possível falar com o GitHub. Verifique sua conexão e tente de novo."); }
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers.get("x-ratelimit-reset")) * 1000, min = Math.max(1, Math.ceil((reset - Date.now()) / 60_000));
    throw new UserError("limit", `O GitHub limita consultas anônimas por hora, e sua conexão atingiu o limite.${reset ? ` Tente de novo em ${min} min.` : " Tente de novo mais tarde."}`);
  }
  if (r.status === 404) throw new UserError("missing", "O GitHub não encontrou esse perfil. Confira se escreveu o nome certo.");
  if (r.status === 409) return null;
  if (!r.ok) throw new UserError("net", `O GitHub respondeu com erro ${r.status}. Tente de novo em instantes.`);
  if (r.status === 204) return null;
  const body = await r.text();
  return body ? JSON.parse(body) : null;
}
export async function loadProfile(login: string) {
  const u = await api(`/users/${login}`);
  if (u.type === "Organization") throw new UserError("org", "Esse endereço é de uma organização. Informe um perfil pessoal.");
  const list: Json[] = await api(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`);
  const repos = list.map((r): BrowserRepo & { fork: boolean } => ({ fork: r.fork, branch: r.default_branch, sizeKb: r.size, language: r.language, facts: { fullName: r.full_name, url: r.html_url, description: r.description, isPrivate: false, isFork: r.fork, archived: r.archived, stars: r.stargazers_count, licenseSpdx: r.license?.spdx_id ?? null, topics: r.topics ?? [], homepage: r.homepage || null, createdAt: r.created_at, pushedAt: r.pushed_at } }));
  return { login: u.login as string, name: (u.name || u.login) as string, avatarUrl: u.avatar_url as string, own: repos.filter((r) => !r.fork && r.sizeKb > 0 && r.facts.fullName.split("/")[1]!.toLowerCase() !== login.toLowerCase()), forks: repos.filter((r) => r.fork).length, total: u.public_repos as number, profileRepo: (repos.find((r) => r.facts.fullName.split("/")[1]!.toLowerCase() === login.toLowerCase())?.branch ?? null) as string | null };
}

const MAX_FILES = 110, MAX_BYTES = 400 * 1024;
/** Escolhe o que ler: tudo o que sustenta critérios e uma fatia representativa do código. */
export function pick(tree: { path: string; size: number }[]): Set<string> {
  const ok = tree.filter((f) => !VENDORED.test(f.path) && f.size > 0 && f.size <= MAX_BYTES && (TEXT_EXT.test(f.path) || TEXT_NAME.test(f.path)));
  const out = new Set<string>();
  const take = (re: RegExp, n: number, sort?: (a: { path: string; size: number }, b: { path: string; size: number }) => number) => { const l = ok.filter((f) => re.test(f.path) && !out.has(f.path)); if (sort) l.sort(sort); for (const f of l.slice(0, n)) if (out.size < MAX_FILES) out.add(f.path); };
  const shallow = (a: { path: string }, b: { path: string }) => a.path.split("/").length - b.path.split("/").length;
  take(/^[^/]+$/, 24, (a, b) => Number(/lock|\.svg$/.test(a.path)) - Number(/lock|\.svg$/.test(b.path)));
  take(/^\.github\//, 10); take(/(^|\/)(package\.json|pyproject\.toml|requirements[^/]*\.txt|go\.mod|Cargo\.toml|pubspec\.yaml|[^/]+\.csproj)$/, 14, shallow);
  take(/(^|\/)(adrs?|decisions?|decisoes)\/.+\.md$/i, 6); take(/(architect|arquitet|threat|vision|visao|purpose|limita|impact)[^/]*\.md$/i, 6, shallow); take(/^docs\/[^/]+\.md$/i, 6); take(/\.env\.example$/, 2);
  const code = /\.(ts|tsx|js|jsx|mjs|vue|svelte|astro|py|rb|go|rs|java|kt|cs|php|dart|swift|ps1|sh|ex)$/i;
  const tests = ok.filter((f) => TEST_PATH.test(f.path) && code.test(f.path)); for (const f of tests.filter((_, i) => i % Math.max(1, Math.ceil(tests.length / 8)) === 0)) if (out.size < MAX_FILES) out.add(f.path);
  take(/\.(html|css)$/i, 3, (a, b) => b.size - a.size);
  const src = ok.filter((f) => code.test(f.path) && !TEST_PATH.test(f.path) && !out.has(f.path)).sort((a, b) => (a.path < b.path ? -1 : 1)), room = MAX_FILES - out.size;
  if (src.length <= room) for (const f of src) out.add(f.path); else for (let i = 0; i < room; i++) out.add(src[Math.floor((i * src.length) / room)]!.path);
  return out;
}
async function text(repo: string, sha: string, path: string): Promise<string | null> {
  const p = path.split("/").map(encodeURIComponent).join("/");
  for (const u of [`https://raw.githubusercontent.com/${repo}/${sha}/${p}`, `https://cdn.jsdelivr.net/gh/${repo}@${sha}/${p}`]) try { const r = await fetch(u); if (r.ok) { const t = await r.text(); return t.slice(0, 8000).includes("\0") ? null : t.replace(/^\uFEFF/, ""); } } catch { /* tenta a próxima origem */ }
  return null;
}
export async function loadRepo(r: BrowserRepo, onProgress: (done: number, total: number) => void) {
  const name = r.facts.fullName;
  const [people, branch] = await Promise.all([api(`/repos/${name}/contributors?per_page=50`), api(`/repos/${name}/branches/${encodeURIComponent(r.branch)}`)]);
  if (!branch) throw new UserError("empty", "Repositório vazio.");
  const sha = branch.commit.sha as string, t = await api(`/repos/${name}/git/trees/${sha}?recursive=1`);
  const tree = (t.tree as Json[]).filter((e) => e.type === "blob" && e.mode !== "120000").map((e) => ({ path: e.path as string, size: e.size as number }));
  const chosen = [...pick(tree)], texts = new Map<string, string | null>();
  let i = 0;
  await Promise.all(Array.from({ length: 10 }, async () => { while (i < chosen.length) { const p = chosen[i++]!; texts.set(p, await text(name, sha, p)); onProgress(texts.size, chosen.length); } }));
  const got = [...texts.values()].filter((x) => x != null).length;
  const readme = chosen.find((p) => /^readme(\.md)?$/i.test(p));
  if (readme && texts.get(readme) == null) throw new UserError("net", "O GitHub não entregou o README deste projeto.");
  if (chosen.length > 3 && got < chosen.length / 2) throw new UserError("net", "O GitHub não entregou os arquivos deste projeto.");
  const files: FileEntry[] = tree.map((f) => ({ ...f, text: texts.get(f.path) ?? null }));
  const contributors = (Array.isArray(people) ? people : []).map((c: Json) => ({ login: c.login as string, contributions: c.contributions as number, bot: c.type === "Bot" || /\[bot\]$/.test(c.login ?? "") }));
  return { files, sha, truncated: !!t.truncated, contributors };
}
