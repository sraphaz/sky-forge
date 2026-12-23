import { localFacts, type History, type RepoFacts } from "./snapshot.ts";
import type { CriterionResult, Methodology } from "./types.ts";
import type { VulnerabilitySource } from "./evaluators/support.ts";

type Json = any;
const GITHUB_API = "https://api.github.com";
const GITHUB_HEADERS = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "skyforge" };

export class ManualReportError extends Error {}

async function github(path: string, token?: string, fetchImpl: typeof fetch = fetch): Promise<Json> {
  let res: Response;
  try {
    res = await fetchImpl(GITHUB_API + path, { headers: { ...GITHUB_HEADERS, ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ManualReportError("Não foi possível consultar o GitHub para completar o relatório. Tente de novo em instantes.");
  }
  if (res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")))) {
    throw new ManualReportError(`O GitHub limitou as consultas para este relatório.${token ? "" : " Defina GITHUB_TOKEN ou tente de novo mais tarde."}`);
  }
  if (res.status === 404 || res.status === 451) throw new ManualReportError("O GitHub não encontrou esse repositório público.");
  if (!res.ok) throw new ManualReportError(`O GitHub respondeu com erro ${res.status} ao completar o relatório.`);
  return res.json();
}

export async function loadPublicGitHubFacts(fullName: string, token?: string, fetchImpl: typeof fetch = fetch): Promise<RepoFacts> {
  const [repo, history] = await Promise.all([
    github(`/repos/${fullName}`, token, fetchImpl),
    loadPublicGitHubHistory(fullName, token, fetchImpl),
  ]);
  return localFacts(fullName, {
    description: repo.description ?? null,
    isPrivate: false,
    isFork: !!repo.fork,
    archived: !!repo.archived,
    stars: Number(repo.stargazers_count) || 0,
    licenseSpdx: repo.license?.spdx_id ?? null,
    topics: Array.isArray(repo.topics) ? repo.topics.filter((x: unknown): x is string => typeof x === "string") : [],
    homepage: repo.homepage || null,
    createdAt: repo.created_at ?? null,
    pushedAt: repo.pushed_at ?? null,
    history,
  });
}

export async function loadPublicGitHubHistory(fullName: string, token?: string, fetchImpl: typeof fetch = fetch): Promise<History> {
  const [people, releases, items] = await Promise.all([
    github(`/repos/${fullName}/contributors?per_page=100`, token, fetchImpl),
    github(`/repos/${fullName}/releases?per_page=20`, token, fetchImpl),
    github(`/repos/${fullName}/issues?state=all&per_page=100`, token, fetchImpl),
  ]);
  const inside = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
  const outside = (list: Json[]) => [...new Set(list.filter((i) => !inside.has(i.author_association) && i.user?.type !== "Bot").map((i) => i.user?.login as string).filter(Boolean))];
  const all = Array.isArray(items) ? items : [];
  const issues = all.filter((i) => !i.pull_request);
  const pulls = all.filter((i) => i.pull_request);
  return {
    contributors: (Array.isArray(people) ? people : []).map((c: Json) => ({ login: c.login as string, contributions: c.contributions as number, bot: c.type === "Bot" || /\[bot\]$/.test(c.login ?? "") })),
    releases: (Array.isArray(releases) ? releases : []).map((r: Json) => ({ tag: String(r.tag_name).slice(0, 60), publishedAt: r.published_at, url: r.html_url })),
    issues: { open: issues.filter((i) => i.state === "open").length, closed: issues.filter((i) => i.state === "closed").length, externalAuthors: outside(issues), url: `https://github.com/${fullName}/issues?q=is%3Aissue` },
    pulls: { open: pulls.filter((i) => i.state === "open").length, merged: pulls.filter((i) => i.pull_request.merged_at).length, closedUnmerged: pulls.filter((i) => i.state === "closed" && !i.pull_request.merged_at).length, externalAuthors: outside(pulls), url: `https://github.com/${fullName}/pulls` },
  };
}

export function createOsvSource(fetchImpl: typeof fetch = fetch): VulnerabilitySource {
  return {
    async check(pkgs) {
      const out: { name: string; version: string; ids: string[] }[] = [];
      try {
        for (let i = 0; i < pkgs.length; i += 500) {
          const part = pkgs.slice(i, i + 500);
          const res = await fetchImpl("https://api.osv.dev/v1/querybatch", { method: "POST", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/json" }, body: JSON.stringify({ queries: part.map((p) => ({ version: p.version, package: { name: p.name, ecosystem: p.ecosystem } })) }) });
          if (!res.ok) return null;
          const { results } = (await res.json()) as { results: { vulns?: { id: string }[] }[] };
          results.forEach((r, j) => { if (r.vulns?.length) out.push({ name: part[j]!.name, version: part[j]!.version, ids: r.vulns.map((v) => v.id) }); });
        }
        return out;
      } catch {
        return null;
      }
    },
  };
}

export function semanticReadFailed(criteria: CriterionResult[], methodology: Methodology): boolean {
  const semantic = new Set(methodology.criteria.filter((c) => c.method === "semantic").map((c) => c.id));
  const applicable = criteria.filter((c) => semantic.has(c.criterionId) && c.status !== "not_applicable");
  return applicable.length > 0 && applicable.every((c) => c.status === "insufficient_evidence");
}
