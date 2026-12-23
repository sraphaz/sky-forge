import { AnthropicProvider, Budget, Project, Snapshot, assess, classify, estimate, plan, readTarball, reportHtml, usd, type Assessment, type Commercial, type Lang, type Methodology, type ModelProvider, type VulnerabilitySource } from "@sky-forge/engine";
import { AppError } from "./errors.ts";
import type { GitHubSource } from "./github.ts";

export interface Delivery { assessment: Assessment; html: string; plan: string; maxUsd: number; ready: boolean }
/** Do nome do projeto ao que se manda ao cliente, com as mesmas fontes da plataforma. Só projeto público; nada dele é executado. */
export async function deliver(gh: GitHubSource, fullName: string, o: { methodology: Methodology; commercial: Commercial; lang: Lang; provider?: ModelProvider; vulnerabilities?: VulnerabilitySource; onEstimate?: (maxUsd: number) => void }): Promise<Delivery> {
  const { methodology: m, commercial: c } = o, signal = AbortSignal.timeout(10 * 60_000), repo = await gh.repo(fullName);
  if (repo.isPrivate) throw new AppError(403, "private", "Este comando só analisa projetos públicos.", "This command only analyses public projects.");
  const sha = await gh.head(repo.fullName, repo.defaultBranch), [gz, history] = await Promise.all([gh.tarball(repo.fullName, sha, signal), gh.history(repo.fullName, true)]), read = readTarball(gz);
  const snap = new Snapshot({ ...repo, history }, sha, read.files, read.truncated), est = estimate(c, m, classify(new Project(snap), new Date()).sourceBytes, o.provider?.model), size = c.size_classes.find((s) => s.id === est.sizeClass)!;
  if (o.provider) o.onEstimate?.(est.maxUsd);
  const a = await assess(snap, { methodology: m, depth: "deep", signal, tokensInPerAgent: size.tokens_in_per_agent, tokensOutPerAgent: size.tokens_out_per_agent, ...(o.vulnerabilities ? { vulnerabilities: o.vulnerabilities } : {}),
    ...(o.provider ? { provider: o.provider, budget: new Budget(est.model, est.maxUsd, (i, out) => usd(c, est.model, i, out)) } : {}) });
  // Só se entrega o que a IA leu por inteiro: um especialista que falhou deixa a frase abaixo nas limitações.
  const failed = a.limitations.some((l) => /não foi concluída|Limite de custo/.test(l.pt)), scored = a.criteria.some((x) => x.origin === "semantic" && x.status === "scored");
  return { assessment: a, html: reportHtml(a, m, o.lang), plan: plan(a, m, o.lang, false), maxUsd: est.maxUsd, ready: !!o.provider && scored && !failed };
}
export { AnthropicProvider };
