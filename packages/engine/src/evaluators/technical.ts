import { posix } from "node:path";
import { SAMPLE_PATH, TEST_PATH } from "../project.ts";
import { T, absence, fileEv, hits, insufficient, notApplicable, scored, type Evaluator } from "./support.ts";

const ASSERT = /\b(assert\w*|expect|should|verify|require\.\w+|XCTAssert\w*|Assert\.\w+|Should\s+-?Be)\b/;
const TEST_CMD = /\b(npm|pnpm|yarn|bun)\s+(run\s+)?[\w:-]*test|\bpytest\b|\bgo test\b|\bcargo test\b|\bdotnet test\b|\bflutter test\b|\bgradlew? .*test|\bmvn .*(test|verify)|\bnode --test\b|\bInvoke-Pester\b|\bphpunit\b|\brspec\b/i;

export const A1: Evaluator = ({ p }) => {
  if (!p.tests.length) return scored(0, T(`Nenhum teste entre ${p.source.length} arquivos de código.`, `No tests among ${p.source.length} source files.`), [absence("arquivos de teste nas convenções usuais", "test files under usual conventions")]);
  const withAssert = p.tests.filter((f) => ASSERT.test(f.text ?? ""));
  // Por amostra, supõe-se nos testes não lidos a mesma proporção de asserções dos lidos.
  const readTests = p.tests.filter((f) => f.text != null), share = readTests.length ? withAssert.length / readTests.length : 0;
  const testBytes = p.snap.partial ? share * p.tests.reduce((s, f) => s + f.size, 0) : withAssert.reduce((s, f) => s + f.size, 0);
  const ratio = testBytes / Math.max(1, p.source.reduce((s, f) => s + f.size, 0));
  const inCi = p.grep(p.workflows, TEST_CMD, 1);
  const base = ratio >= 0.25 ? 3 : ratio >= 0.08 ? 2 : 1;
  const score = base === 3 && inCi.length ? 4 : base;
  return scored(score, T(
    `${withAssert.length} arquivos de teste com asserções para ${p.source.length} de código (proporção ${ratio.toFixed(2)})${inCi.length ? ", executados no CI" : ""}. A cobertura de linhas não foi medida.`,
    `${withAssert.length} test files with assertions for ${p.source.length} source files (ratio ${ratio.toFixed(2)})${inCi.length ? ", run in CI" : ""}. Line coverage was not measured.`),
    [...withAssert.slice(0, 4).map((f) => fileEv(f.path, undefined, undefined, "test")), ...hits(inCi, "pipeline")], "medium");
};

export const A2: Evaluator = ({ p }) => {
  if (!p.workflows.length) {
    const scripts = p.snap.find(/^(Makefile|justfile|Taskfile\.yml|build\.(sh|ps1)|scripts\/.*build[^/]*)$/i);
    const pkg = p.grep(p.snap.find(/(^|\/)package\.json$/), /"build"\s*:/, 1);
    const ev = [...scripts.slice(0, 2).map((f) => fileEv(f.path)), ...hits(pkg)];
    return ev.length ? scored(1, T("Há script local de build, sem integração contínua.", "There is a local build script, but no continuous integration."), ev)
      : scored(0, T("Nenhuma automação de build ou entrega.", "No build or delivery automation."), [absence("workflows de CI e scripts de build", "CI workflows and build scripts")]);
  }
  const test = p.grep(p.workflows, TEST_CMD, 1);
  const build = p.grep(p.workflows, /\bbuild\b|\bcompile\b|\bpublish\b|validate/i, 1);
  const deliver = p.grep(p.workflows, /deploy|release|docker\/build-push|publish/i, 1);
  const score = test.length && build.length ? (deliver.length ? 4 : 3) : 2;
  return scored(score, T(`CI com ${[build.length && "build", test.length && "testes", deliver.length && "entrega"].filter(Boolean).join(", ") || "etapas não reconhecidas"}.`,
    `CI with ${[build.length && "build", test.length && "tests", deliver.length && "delivery"].filter(Boolean).join(", ") || "unrecognized steps"}.`),
    [...hits(build, "pipeline"), ...hits(test, "pipeline"), ...hits(deliver, "pipeline")]);
};

export const A3: Evaluator = ({ p }) => {
  const { manifests, lockfiles, unpinned, runtime, dev } = p.deps;
  const bot = p.snap.find(/^\.github\/dependabot\.ya?ml$|(^|\/)renovate\.json5?$|^\.renovaterc/);
  const total = runtime.length + dev.length;
  const score = lockfiles.length ? (bot.length ? 4 : 3) : unpinned > total / 2 ? 1 : 2;
  return scored(score, T(`${total} dependências diretas em ${manifests.length} manifesto(s); ${lockfiles.length} lockfile(s)${bot.length ? "; atualização automatizada" : ""}.`,
    `${total} direct dependencies in ${manifests.length} manifest(s); ${lockfiles.length} lockfile(s)${bot.length ? "; automated updates" : ""}.`),
    [...manifests.slice(0, 3), ...lockfiles.slice(0, 3), ...bot.map((f) => f.path)].map((x) => fileEv(x)));
};

export const A4: Evaluator = ({ p }) => {
  const sized = p.source.map((f) => ({ path: f.path, n: f.text == null ? Math.round(f.size / 34) : p.snap.lines(f.path).length })).sort((a, b) => b.n - a.n);
  const total = sized.reduce((s, f) => s + f.n, 0);
  const long = sized.filter((f) => f.n > 500);
  const share = long.reduce((s, f) => s + f.n, 0) / Math.max(1, total);
  const score = share > 0.6 && long.some((f) => f.n > 1500) ? 0 : share > 0.4 ? 1 : share > 0.2 ? 2 : share > 0.05 ? 3 : 4;
  return scored(score, T(`${long.length} arquivo(s) com mais de 500 linhas concentram ${Math.round(share * 100)}% do código.`, `${long.length} file(s) over 500 lines hold ${Math.round(share * 100)}% of the code.`),
    sized.slice(0, 4).map((f) => ({ ...fileEv(f.path), note: T(`${f.n} linhas`, `${f.n} lines`) })), "medium");
};

export const A5: Evaluator = ({ p }) => {
  const silent: { path: string; line: number; text: string }[] = [];
  let handled = 0;
  for (const f of p.source) {
    const lines = p.snap.lines(f.path);
    lines.forEach((l, i) => {
      if (l.length > 1000) return;
      const next = lines[i + 1] ?? "";
      if (/\bcatch\b\s*(\([^)]*\))?\s*\{/.test(l)) {
        handled++;
        // Bloco vazio sem comentário: quem comenta explicou por que ignorou.
        if (/\bcatch\b\s*(\([^)]*\))?\s*\{\s*\}/.test(l) || (/\{\s*$/.test(l) && /^\s*\}/.test(next))) silent.push({ path: f.path, line: i + 1, text: l.trim().slice(0, 200) });
      } else if (/^\s*except\b[^:]*:/.test(l)) {
        handled++;
        if (/:\s*pass\s*$/.test(l) || /^\s*pass\s*$/.test(next)) silent.push({ path: f.path, line: i + 1, text: l.trim().slice(0, 200) });
      } else if (/-ErrorAction\s+(SilentlyContinue|Ignore)/i.test(l)) {
        handled++;
      } else if (/if err != nil|\.catch\(|Result<|rescue\b|\btrap\b|\$ErrorActionPreference/.test(l)) handled++;
    });
  }
  if (!handled) return insufficient(T("Nenhum tratamento de erro reconhecido; não é possível distinguir ausência de necessidade.", "No recognized error handling; absence cannot be told apart from lack of need."));
  const share = silent.length / handled;
  const score = silent.length === 0 ? 4 : silent.length === 1 || share < 0.05 ? 3 : share < 0.2 ? 2 : share < 0.5 ? 1 : 0;
  return scored(score, T(`${silent.length} de ${handled} pontos de tratamento descartam o erro sem registro nem comentário.`, `${silent.length} of ${handled} handling points drop the error with no log or comment.`),
    silent.length ? hits(silent) : [{ type: "repository", note: T(`${handled} pontos de tratamento examinados em ${p.source.length} arquivos`, `${handled} handling points examined in ${p.source.length} files`) }], "medium");
};

export const A6: Evaluator = ({ p }) => {
  const lint = p.snap.find(/(^|\/)(\.eslintrc[^/]*|eslint\.config\.[a-z]+|biome\.jsonc?|\.oxlintrc\.json|ruff\.toml|\.flake8|\.pylintrc|\.golangci\.ya?ml|clippy\.toml|analysis_options\.yaml|\.rubocop\.yml|phpcs\.xml|PSScriptAnalyzerSettings\.psd1|\.stylelintrc[^/]*)$/);
  const ruffInToml = p.grep(p.snap.find(/(^|\/)pyproject\.toml$/), /^\[tool\.(ruff|flake8|pylint)/, 1);
  const types = [...p.snap.find(/(^|\/)(tsconfig[^/]*\.json|mypy\.ini|pyrightconfig\.json)$/).slice(0, 2), ...p.source.filter((f) => /\.(go|rs|java|kt|cs|dart|swift|scala)$/.test(f.path)).slice(0, 1)];
  const editor = p.snap.find(/(^|\/)(\.editorconfig|\.prettierrc[^/]*)$/);
  const ci = p.grep(p.workflows, /\b(lint|eslint|biome|ruff|mypy|tsc|typecheck|analyze|clippy|golangci|format --check|astro check)\b/i, 1);
  const L = lint.length + ruffInToml.length > 0, Y = types.length > 0;
  const score = L && Y ? (ci.length ? 4 : 3) : L || Y ? 2 : editor.length ? 1 : 0;
  const ev = [...lint.slice(0, 2), ...types, ...(L || Y ? [] : editor.slice(0, 1))].map((f) => fileEv(f.path)).concat(hits(ruffInToml), hits(ci, "pipeline"));
  return scored(score, T(`${L ? "Lint" : "Sem lint"}, ${Y ? "tipos verificáveis" : "sem checagem de tipos"}${ci.length ? ", exigidos no CI" : ""}.`, `${L ? "Lint" : "No lint"}, ${Y ? "checkable types" : "no type checking"}${ci.length ? ", enforced in CI" : ""}.`),
    ev.length ? ev : [absence("configuração de lint ou de tipos", "lint or type configuration")]);
};

export const B1: Evaluator = ({ p }) => {
  if (p.source.length < 5) return notApplicable(T("Projeto pequeno demais para exigir módulos.", "Project too small to require modules."));
  const dirs = new Map<string, number>();
  for (const f of p.source) { const d = posix.dirname(f.path); dirs.set(d, (dirs.get(d) ?? 0) + f.size); }
  const total = [...dirs.values()].reduce((a, b) => a + b, 0);
  const ranked = [...dirs].sort((a, b) => b[1] - a[1]);
  const top = ranked[0]![1] / total;
  const score = dirs.size === 1 ? (p.source.length > 15 ? 1 : 2) : top > 0.8 ? 1 : top > 0.6 ? 2 : top > 0.4 || dirs.size < 4 ? 3 : 4;
  return scored(score, T(`${dirs.size} diretórios de código; o maior concentra ${Math.round(top * 100)}%.`, `${dirs.size} code directories; the largest holds ${Math.round(top * 100)}%.`),
    ranked.slice(0, 4).map(([d, b]) => ({ type: "repository", path: d, note: T(`${Math.round((b / total) * 100)}% do código`, `${Math.round((b / total) * 100)}% of the code`) })), "medium");
};

/** Grafo de imports relativos (JS/TS/Python) e componentes fortemente conexos (Tarjan iterativo). */
export const B2: Evaluator = ({ p }) => {
  if (p.readShare < 0.98) return insufficient(T("Ciclos só podem ser avaliados com todo o código lido; esta leitura foi por amostra.", "Cycles can only be assessed with all code read; this reading was sampled."));
  const files = p.source.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs|py|vue|svelte|astro)$/.test(f.path));
  if (files.length < 5 || files.length < p.source.length * 0.5) return insufficient(T("O grafo de dependências é calculado para JavaScript, TypeScript e Python; a maior parte deste código está em outra linguagem.", "The dependency graph is computed for JavaScript, TypeScript and Python; most of this code is in another language."));
  const set = new Set(files.map((f) => f.path));
  const line = new Map<string, number>();
  const resolve = (from: string, spec: string): string | null => {
    const base = posix.normalize(posix.join(posix.dirname(from), spec));
    for (const c of [base, ...["ts", "tsx", "js", "jsx", "mjs", "cjs", "vue", "svelte", "astro"].flatMap((e) => [`${base}.${e}`, `${base}/index.${e}`]), base.replace(/\.js$/, ".ts"), `${base}.py`, `${base}/__init__.py`]) if (set.has(c)) return c;
    return null;
  };
  const graph = new Map<string, string[]>();
  for (const f of files) {
    const out = new Set<string>();
    p.snap.lines(f.path).forEach((l, i) => {
      if (l.length > 1000 || /^\s*import\s+type\b/.test(l)) return;
      const spec = /(?:from|import|require\()\s*["'](\.[^"']+)["']/.exec(l)?.[1];
      const py = /^\s*from\s+(\.+)([\w.]*)\s+import/.exec(l);
      const to = spec ? resolve(f.path, spec) : py ? resolve(f.path, `${"../".repeat(py[1]!.length - 1)}./${py[2]!.replace(/\./g, "/")}`) : null;
      if (to && to !== f.path) { out.add(to); line.set(`${f.path}>${to}`, i + 1); }
    });
    graph.set(f.path, [...out]);
  }
  const edges = [...graph.values()].reduce((s, a) => s + a.length, 0);
  if (!edges) return insufficient(T("Nenhum import relativo resolvido.", "No relative import resolved."));
  const cycles = stronglyConnected(graph).filter((c) => c.length > 1);
  const inCycle = cycles.reduce((s, c) => s + c.length, 0) / files.length;
  const score = !cycles.length ? 4 : cycles.length === 1 && inCycle < 0.1 ? 3 : inCycle < 0.15 ? 2 : inCycle < 0.4 ? 1 : 0;
  const ev = cycles.slice(0, 4).map((c) => {
    const a = c[0]!, b = graph.get(a)!.find((x) => c.includes(x))!;
    return { ...fileEv(a, line.get(`${a}>${b}`)), note: T(`ciclo com ${b}`, `cycle with ${b}`) };
  });
  return scored(score, T(`${edges} dependências internas entre ${files.length} arquivos; ${cycles.length} ciclo(s).`, `${edges} internal dependencies among ${files.length} files; ${cycles.length} cycle(s).`),
    ev.length ? ev : [{ type: "repository", note: T(`grafo com ${edges} arestas, sem ciclos`, `graph with ${edges} edges, no cycles`) }]);
};

export function stronglyConnected(graph: Map<string, string[]>): string[][] {
  const index = new Map<string, number>(), low = new Map<string, number>(), on = new Set<string>();
  const stack: string[] = [], out: string[][] = [];
  let n = 0;
  for (const root of graph.keys()) {
    if (index.has(root)) continue;
    const work: [string, number][] = [[root, 0]];
    while (work.length) {
      const top = work.at(-1)!;
      const [v, i] = top;
      if (i === 0) { index.set(v, n); low.set(v, n++); stack.push(v); on.add(v); }
      const next = graph.get(v)?.[i];
      if (next !== undefined) {
        top[1]++;
        if (!index.has(next)) work.push([next, 0]);
        else if (on.has(next)) low.set(v, Math.min(low.get(v)!, index.get(next)!));
      } else {
        if (low.get(v) === index.get(v)) { const c: string[] = []; let w: string; do { w = stack.pop()!; on.delete(w); c.push(w); } while (w !== v); out.push(c.sort()); }
        work.pop();
        const parent = work.at(-1)?.[0];
        if (parent) low.set(parent, Math.min(low.get(parent)!, low.get(v)!));
      }
    }
  }
  return out;
}

export const ADR = /(^|\/)(adrs?|decisions?|decisoes)\/(?!.*(template|readme|index)).+\.(md|adoc)$/i;
export const B3: Evaluator = ({ p }) => {
  const adrs = p.snap.find(ADR);
  if (!adrs.length) {
    const mention = p.grep(p.docs, /decis[ãõ]o arquitetural|architecture decision|por que escolhemos|why we chose/i, 2);
    return mention.length ? scored(1, T("Decisões mencionadas, sem registro próprio.", "Decisions mentioned, with no dedicated record."), hits(mention), "medium")
      : scored(0, T("Nenhum registro de decisão arquitetural.", "No architecture decision on record."), [absence("diretórios de ADR ou decisões", "ADR or decision directories")]);
  }
  const read = adrs.filter((f) => f.text != null);
  const rich = read.filter((f) => /alternativ/i.test(f.text ?? "") && /consequ[êe]nc/i.test(f.text ?? ""));
  const score = adrs.length < 3 ? 2 : rich.length >= read.length / 2 ? 4 : 3;
  return scored(score, T(`${adrs.length} decisões registradas; ${rich.length} com alternativas e consequências.`, `${adrs.length} decisions on record; ${rich.length} with alternatives and consequences.`), adrs.slice(0, 6).map((f) => fileEv(f.path, undefined, undefined, "adr")));
};

export const B4: Evaluator = ({ p }) => {
  const doc = p.snap.find(/(^|\/)(architecture|arquitetura|arch)[^/]*(\.md|\/[^/]+\.md)$/i);
  const diagram = [...p.grep(p.docs, /^```(mermaid|plantuml|c4)/, 2).map((h) => fileEv(h.path, h.line)), ...p.snap.find(/\.(c4|puml|drawio|dsl)$|(arch|c4|context|container)[^/]*\.(svg|png)$/i).slice(0, 2).map((f) => fileEv(f.path))];
  const section = p.readme ? p.headings([p.readme], /(arquitetura|architecture|estrutura|structure|how it works|como funciona)/i, 1) : [];
  const score = doc.length ? (diagram.length ? 4 : 3) : section.length || diagram.length ? 2 : 0;
  return scored(score, T(`${doc.length ? "Documento de arquitetura" : section.length ? "Seção de estrutura no README" : diagram.length ? "Só diagramas, sem texto que os explique" : "Sem descrição da arquitetura"}${diagram.length && (doc.length || section.length) ? ", com diagrama" : ""}.`, `${doc.length ? "Architecture document" : section.length ? "Structure section in the README" : diagram.length ? "Diagrams only, with no text explaining them" : "No architecture description"}${diagram.length && (doc.length || section.length) ? ", with a diagram" : ""}.`),
    score ? [...doc.slice(0, 2).map((f) => fileEv(f.path)), ...hits(section, "readme"), ...diagram] : [absence("documento, seção ou diagrama de arquitetura", "architecture document, section or diagram")], "medium");
};

export const B5: Evaluator = ({ p }) => {
  const envUse = p.grep(p.source, /process\.env|import\.meta\.env|os\.environ|os\.getenv|IConfiguration|GetEnvironmentVariable|\$env:|String\.fromEnvironment|os\.Getenv|env::var/, 2);
  const example = p.snap.find(/(^|\/)(\.env\.(example|sample|template)|appsettings\.json|config\.example\.[a-z]+)$/i);
  const container = p.snap.find(/(^|\/)(Dockerfile[^/]*|docker-compose[^/]*\.ya?ml|compose\.ya?ml|devcontainer\.json|flake\.nix)$/);
  const documented = p.grep(p.docs, /environment variable|vari[áa]ve(l|is) de ambiente|\.env\b/i, 1);
  const hard = p.grep(p.source.filter((f) => !SAMPLE_PATH.test(f.path)), /["'](https?:\/\/(?!127\.|0\.0\.0\.0|10\.0\.2\.2)(\d{1,3}\.){3}\d{1,3}|[A-Z]:\\\\Users)/, 2);
  const external = envUse.length + example.length > 0;
  const base = external ? (example.length || documented.length ? (container.length ? 4 : 3) : 2) : container.length ? 2 : 1;
  const score = hard.length ? Math.min(base, external ? 2 : 0) : base;
  return scored(score, T(`Configuração ${external ? "externa" : "não externalizada"}${example.length || documented.length ? " e documentada" : ""}${container.length ? "; contêiner disponível" : ""}${hard.length ? "; endereço fixo no código" : ""}.`, `Configuration ${external ? "externalized" : "not externalized"}${example.length || documented.length ? " and documented" : ""}${container.length ? "; container available" : ""}${hard.length ? "; hard-coded address" : ""}.`),
    [...hits(hard), ...hits(envUse), ...example.slice(0, 1).map((f) => fileEv(f.path)), ...hits(documented), ...container.slice(0, 1).map((f) => fileEv(f.path))].concat(external || container.length || hard.length ? [] : [absence("leitura de ambiente, exemplo de configuração ou contêiner", "environment reads, config example or container")]), "medium");
};

const SECRET: [string, RegExp][] = [
  ["AWS access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/], ["GitHub token", /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{32,}/], ["OpenAI key", /\bsk-(proj-)?[A-Za-z0-9_-]{40,}\b/], ["Stripe live key", /\b[rs]k_live_[A-Za-z0-9]{20,}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/], ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{20,}\b/], ["private key", /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
];
export function redactSecrets(text: string): string {
  return SECRET.reduce((t, [, re]) => t.replace(new RegExp(re.source, "g"), "[segredo removido]"), text)
    .replace(/((?:password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*["'])[^"'\s]{8,}(["'])/gi, "$1[removido]$2");
}

export const C1: Evaluator = ({ p }) => {
  const all: { path: string; line: number; kind: string }[] = [];
  for (const f of p.snap.own) {
    if (f.text == null) continue;
    p.snap.lines(f.path).forEach((l, i) => { if (l.length < 4000 && !/EXAMPLE|xxxx|\.\.\./i.test(l)) for (const [kind, re] of SECRET) if (re.test(l)) all.push({ path: f.path, line: i + 1, kind }); });
  }
  // Em teste ou exemplo costuma ser valor fictício: pede conferência, não é tratado como exposição.
  const inSample = (path: string) => SAMPLE_PATH.test(path) || TEST_PATH.test(path);
  const found = all.filter((s) => !inSample(s.path)), sample = all.filter((s) => inSample(s.path));
  // O valor nunca é copiado para a evidência: só o tipo e o local.
  if (found.length) return scored(0, T(`${found.length} credencial(is) com formato conhecido no código. Pode haver falso positivo; trate como exposta até confirmar.`, `${found.length} credential(s) in a known format in the code. May be a false positive; treat as exposed until confirmed.`),
    found.map((s) => ({ ...fileEv(s.path, s.line), note: T(`formato de ${s.kind}; valor omitido`, `${s.kind} format; value omitted`) })));
  const env = p.snap.own.filter((f) => /(^|\/)\.env(\.(local|production|development|staging))?$/.test(f.path) && /=\s*\S/.test(f.text ?? ""));
  if (env.length) return scored(1, T("Arquivo de ambiente com valores versionado.", "Environment file with values committed."), env.map((f) => fileEv(f.path)));
  if (sample.length) return scored(2, T(`${sample.length} valor(es) com formato de credencial em testes ou exemplos. Confirme que são fictícios.`, `${sample.length} value(s) in a credential format in tests or samples. Confirm they are fictional.`),
    sample.map((s) => ({ ...fileEv(s.path, s.line), note: T(`formato de ${s.kind}; valor omitido`, `${s.kind} format; value omitted`) })), "low");
  const ignore = p.grep(p.snap.find(/(^|\/)\.gitignore$/), /^\/?\*?\*?\/?\.env/, 1);
  const scan = [...p.snap.find(/(^|\/)\.gitleaks\.toml$|(^|\/)\.secrets\.baseline$/).map((f) => fileEv(f.path)), ...hits(p.grep(p.workflows, /gitleaks|trufflehog|detect-secrets/i, 1), "pipeline")];
  return scored(scan.length && ignore.length ? 4 : ignore.length || scan.length ? 3 : 2, T(`Nenhuma credencial de formato conhecido no commit analisado${ignore.length ? "; arquivos de ambiente excluídos" : ""}${scan.length ? "; varredura automática" : ""}. O histórico não foi verificado.`, `No credential in a known format in the analyzed commit${ignore.length ? "; environment files excluded" : ""}${scan.length ? "; automated scanning" : ""}. History was not checked.`),
    [{ type: "repository", note: T(`${SECRET.length} formatos procurados em ${p.snap.own.length} arquivos`, `${SECRET.length} formats searched in ${p.snap.own.length} files`) }, ...hits(ignore), ...scan], "medium");
};

export const C2: Evaluator = async ({ p, vulnerabilities }) => {
  const pkgs = p.deps.pinned;
  if (!pkgs.length) return insufficient(T("Nenhum lockfile em formato suportado (npm, pnpm ou requirements com versão exata).", "No lockfile in a supported format (npm, pnpm or exactly pinned requirements)."));
  if (!vulnerabilities) return insufficient(T("Consulta a vulnerabilidades desativada neste ambiente ou sem consentimento para repositório privado.", "Vulnerability lookup disabled here, or no consent for a private repository."));
  const bad = await vulnerabilities.check(pkgs);
  if (!bad) return insufficient(T("A base de vulnerabilidades não respondeu.", "The vulnerability database did not respond."));
  const n = new Set(bad.map((b) => b.name)).size;
  return scored(n === 0 ? 4 : n === 1 ? 3 : n <= 3 ? 2 : n <= 10 ? 1 : 0, T(`${n} de ${pkgs.length} pacotes travados têm vulnerabilidade publicada na OSV.`, `${n} of ${pkgs.length} pinned packages have a vulnerability published in OSV.`),
    n ? bad.slice(0, 8).map((b) => ({ type: "external", url: `https://osv.dev/vulnerability/${encodeURIComponent(b.ids[0]!)}`, note: T(`${b.name} ${b.version}`, `${b.name} ${b.version}`) })) : p.deps.lockfiles.slice(0, 2).map((f) => fileEv(f)));
};

export const C3: Evaluator = ({ p }) => {
  const policy = p.snap.find(/(^|\/)SECURITY\.md$/i);
  const auto = [...p.snap.find(/^\.github\/(dependabot\.ya?ml|workflows\/codeql[^/]*\.ya?ml)$/).map((f) => fileEv(f.path)), ...hits(p.grep(p.workflows, /codeql|semgrep|trivy|snyk|gitleaks|npm audit|pip-audit/i, 1), "pipeline")];
  const threat = p.snap.find(/threat[-_ ]?model|modelo[-_ ]de[-_ ]amea/i);
  const mention = p.readme ? p.headings([p.readme], /segurança|security/i, 1) : [];
  const n = [policy.length, auto.length, threat.length].filter(Boolean).length;
  const score = n === 3 ? 4 : policy.length && auto.length ? 3 : n >= 1 ? 2 : mention.length ? 1 : 0;
  return scored(score, T(`Política: ${policy.length ? "sim" : "não"}; automação: ${auto.length ? "sim" : "não"}; modelo de ameaças: ${threat.length ? "sim" : "não"}.`, `Policy: ${policy.length ? "yes" : "no"}; automation: ${auto.length ? "yes" : "no"}; threat model: ${threat.length ? "yes" : "no"}.`),
    score ? [...policy.map((f) => fileEv(f.path)), ...auto, ...threat.slice(0, 2).map((f) => fileEv(f.path)), ...hits(mention, "readme")] : [absence("SECURITY.md, análise automática ou modelo de ameaças", "SECURITY.md, automated analysis or threat model")]);
};

const RISKY = /\beval\s*\(|new Function\s*\(|shell\s*=\s*True|os\.system\s*\(|verify\s*=\s*False|rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|pickle\.loads?\s*\(|yaml\.load\s*\((?!.*Safe)|dangerouslySetInnerHTML|\bInvoke-Expression\b|child_process["'].*\bexec\b|(query|execute|ExecuteSqlRaw)\s*\(\s*(f["']|`[^`]*\$\{|["'][^"']*["']\s*\+)/;
export const C4: Evaluator = ({ p }) => {
  const found = p.grep(p.source, RISKY, 200).filter((h) => !/^\s*(\/\/|#|\*)/.test(h.text));
  const density = found.length / Math.max(1, p.source.length * p.readShare);
  const score = !found.length ? 4 : found.length === 1 ? 3 : density < 0.05 ? 2 : density < 0.2 ? 1 : 0;
  return scored(score, T(`${found.length} construção(ões) de risco em ${p.source.length} arquivos. Cada uma pede revisão humana; o uso pode ser legítimo.`, `${found.length} risky construct(s) in ${p.source.length} files. Each needs human review; the use may be legitimate.`),
    found.length ? hits(found) : [{ type: "repository", note: T(`padrões de execução dinâmica, TLS desativado e SQL concatenado procurados em ${p.source.length} arquivos`, `dynamic execution, disabled TLS and concatenated SQL searched in ${p.source.length} files`) }], "medium");
};

export const C5: Evaluator = ({ p }) => {
  const signs = [
    p.grep(p.source, /\blogger\.|structlog|winston|pino|Serilog|ILogger|logging\.getLogger|slog\.|opentelemetry|sentry/i, 1),
    p.grep(p.source, /["'/]health(z|check)?["'/]|MapHealthChecks|\/readyz/i, 1),
    p.grep(p.source, /timeout|AbortSignal|retry|Polly|backoff|circuit/i, 1),
    p.grep(p.docs, /rollback|restore|backup|recupera[çc][ãa]o|disaster/i, 1),
  ];
  const n = signs.filter((s) => s.length).length;
  return scored(n, T(`${n} de 4 sinais presentes: registro, saúde, tempo limite e recuperação.`, `${n} of 4 signals present: logging, health, timeouts and recovery.`), n ? signs.flatMap((s) => hits(s)) : [absence("registro, verificação de saúde, tempo limite e recuperação", "logging, health checks, timeouts and recovery")], "medium");
};
