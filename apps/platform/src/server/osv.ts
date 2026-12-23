import type { VulnerabilitySource } from "@sky-forge/engine";
/** Consulta a OSV.dev só com nome e versão de pacotes. Em repositório privado, exige consentimento. */
export const osv: VulnerabilitySource = {
  async check(pkgs) {
    const out: { name: string; version: string; ids: string[] }[] = [];
    try {
      for (let i = 0; i < pkgs.length; i += 500) {
        const part = pkgs.slice(i, i + 500);
        const res = await fetch("https://api.osv.dev/v1/querybatch", { method: "POST", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/json" }, body: JSON.stringify({ queries: part.map((p) => ({ version: p.version, package: { name: p.name, ecosystem: p.ecosystem } })) }) });
        if (!res.ok) return null;
        const { results } = (await res.json()) as { results: { vulns?: { id: string }[] }[] };
        results.forEach((r, j) => { if (r.vulns?.length) out.push({ name: part[j]!.name, version: part[j]!.version, ids: r.vulns.map((v) => v.id) }); });
      }
      return out;
    } catch { return null; }
  },
};
