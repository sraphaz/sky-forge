/**
 * GitHub fictício do modo demonstração. Pessoas, projetos e textos são inventados; os resultados vêm do
 * motor real rodando sobre estes arquivos. Nada daqui descreve alguém ou algum projeto existente.
 */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import type { History } from "@sky-forge/engine";
import { AppError } from "./errors.ts";
import type { ExternalWork, GhRepo, GhUser, GitHubSource } from "./github.ts";

type Files = Record<string, string>;
interface DemoRepo { name: string; description: string; versions: Files[]; people: [string, number][]; fork?: boolean; private?: boolean; language?: string; stars?: number; daysAgo: number; topics?: string[] }
const MIT = "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\n";
const CI = (steps: string) => `on:\n  push:\n    paths: ["src/**", "tests/**"]\nconcurrency:\n  group: ci\n  cancel-in-progress: true\njobs:\n  ci:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          cache: npm\n${steps.split("|").map((s) => `      - run: ${s}\n`).join("")}`;
const fn = (n: string, body: string) => `/** ${body} */\nexport function ${n}(value: number, limit = 100): number {\n  if (!Number.isFinite(value)) throw new RangeError("${n}: valor inválido");\n  return Math.min(value, limit);\n}\n`;
const ts = (dir: string, names: string[], about: string): Files => Object.fromEntries(names.flatMap((n) => [[`src/${dir}/${n}.ts`, fn(n, `${about}: ${n}.`)]]));
const tests = (dir: string, names: string[]): Files => Object.fromEntries(names.map((n) => [`tests/${n}.test.ts`, `import { test } from "node:test";\nimport assert from "node:assert";\nimport { ${n} } from "../src/${dir}/${n}.ts";\n\ntest("${n} respeita o limite", () => {\n  assert.equal(${n}(4), 4);\n  assert.equal(${n}(400), 100);\n  assert.throws(() => ${n}(Number.NaN));\n});\n`]));
const adr = (n: number, t: string) => ({ [`docs/adr/ADR-000${n}-${t.toLowerCase().replace(/\W+/g, "-")}.md`]: `# ${t}\n\n## Decisão\n${t}.\n\n## Alternativas consideradas\nServiço pago; planilha compartilhada.\n\n## Consequências\nOperação simples, com limite de volume documentado.\n` });
const pkg = (name: string, version: string, deps: Record<string, string>, scripts: Record<string, string> = {}) => JSON.stringify({ name, version, scripts, dependencies: deps, devDependencies: { typescript: "5.9.0" } }, null, 2);

const page = (a11y: boolean) => a11y
  ? `export const Pagina = () => (\n  <main>\n    <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>\n    <label htmlFor="turno">Turno</label>\n    <input id="turno" aria-describedby="ajuda" />\n    <img src="/canteiro.png" alt="Canteiro de hortaliças" />\n  </main>\n);\n`
  : `export const Pagina = () => (\n  <main>\n    <input placeholder="Turno" />\n  </main>\n);\n`;
const hortaBase: Files = {
  "README.md": `# Horta do Bairro\n\nAplicativo comunitário que organiza a escala de cuidado de hortas urbanas mantidas por vizinhos.\n\n## Propósito\n\nO problema que o projeto resolve é a perda de canteiros por falta de combinação entre as pessoas.\nFeito para moradores que dividem uma horta.\n\n## Instalação\n\n\`\`\`sh\nnpm install\nnpm run build\n\`\`\`\n\n## Uso\n\nVeja a [arquitetura](docs/arquitetura.md) e a [licença](LICENSE).\n`,
  LICENSE: MIT, ".gitignore": "node_modules\n.env\n", "docs/arquitetura.md": "# Arquitetura\n\n```mermaid\ngraph LR\n  web --> api --> banco\n```\n",
  "package.json": pkg("horta-do-bairro", "0.8.0", { fastify: "5.6.0", react: "19.2.0", pg: "8.16.0" }, { build: "tsc", test: "node --test" }), "package-lock.json": JSON.stringify({ packages: { "node_modules/fastify": { version: "5.6.0" } } }), "tsconfig.json": "{}",
  ...ts("escala", ["turno", "rodizio", "ausencia", "convite", "lembrete"], "Regra da escala"), ...ts("canteiro", ["plantio", "rega", "colheita", "praga"], "Registro do canteiro"), ...ts("conta", ["perfil", "acesso", "aviso"], "Conta da pessoa"),
  "src/api/server.ts": `import { turno } from "../escala/turno.ts";\nimport { rega } from "../canteiro/rega.ts";\n\nconst port = Number(process.env.PORT ?? 3000);\nexport const rotas = { "/health": () => "ok", "/turno": () => turno(1), "/rega": () => rega(1) };\nexport function iniciar() {\n  try {\n    return { port, timeout: 5000 };\n  } catch (e) {}\n}\n`,
  "src/web/Pagina.tsx": page(false), ...tests("escala", ["turno", "rodizio"]),
};
const hortaBetter: Files = {
  ...hortaBase, "src/web/Pagina.tsx": page(true), "src/web/tema.css": ":focus-visible { outline: 2px solid }\n@media (prefers-reduced-motion: reduce) { * { animation: none } }\n", "index.html": `<html lang="pt-BR"><body></body></html>\n`,
  "src/api/server.ts": hortaBase["src/api/server.ts"]!.replace("catch (e) {}", "catch (erro) {\n    logger.error(erro);\n    throw erro;\n  }").replace("const port", `import { logger } from "../conta/logger.ts";\n\nconst port`),
  "src/conta/logger.ts": "export const logger = { error: (e: unknown) => console.error(JSON.stringify({ nivel: 'erro', mensagem: String(e) })) };\n",
  "src/conta/dados.ts": "export function exportarDados(pessoa: { id: string }) {\n  return JSON.stringify(pessoa);\n}\nexport function excluirConta(id: string) {\n  return { id, excluida: true };\n}\n",
  "eslint.config.js": "export default [];\n", "CHANGELOG.md": "# Changelog\n\n## 0.9.0\nExportação e exclusão de dados.\n\n## 0.8.0\nLembretes.\n\n## 0.7.0\nRodízio.\n", "SECURITY.md": "# Segurança\n\nReporte para seguranca@example.org.\n", ".github/dependabot.yml": "version: 2\n",
  ".github/workflows/ci.yml": CI("npm run lint|npm run build|npm test|npm run deploy"), "docs/limites.md": "# Limitações\n\nNão funciona sem conexão.\n\n# Alternativas\n\nPlanilha compartilhada.\n\n# Riscos\n\nA escala pública pode expor horários; por isso é restrita ao grupo.\n",
  ...adr(1, "Postgres próprio"), ...adr(2, "Escala por rodízio"), ...adr(3, "Sem rastreamento de localização"), ...tests("canteiro", ["plantio", "rega", "colheita", "praga"]), ...tests("conta", ["perfil", "acesso", "aviso"]), ...tests("escala", ["ausencia", "convite", "lembrete"]), ".env.example": "PORT=3000\n", Dockerfile: "FROM node:22\n",
};
const lib = (name: string, what: string, names: string[], full: boolean): Files => ({
  "README.md": `# ${name}\n\n${what}\n\n## Por que existe\n\nO problema que motivou a biblioteca foi repetir a mesma conta em cada projeto.\nFeita para desenvolvedores de ferramentas de campo.\n\n## Instalação\n\n\`\`\`sh\nnpm install ${name}\n\`\`\`\n\n## Uso\n\nVeja [o exemplo](examples/basico.ts) e o [histórico](CHANGELOG.md).\n\n## Limitações\n\nNão converte unidades regionais.\n`,
  LICENSE: MIT, "CHANGELOG.md": "# Changelog\n\n## 1.3.0\n\n## 1.2.0\n\n## 1.0.0\n", "examples/basico.ts": `import {} from "${name}";\n`, ".gitignore": ".env\nnode_modules\n", "tsconfig.json": "{}",
  "package.json": pkg(name, "1.3.0", {}, { build: "tsc", test: "node --test", lint: "eslint ." }), "package-lock.json": "{}", ...ts("core", names.slice(0, 3), "Conversão"), ...ts("formato", names.slice(3), "Formatação"),
  ...(full ? { ...tests("core", names.slice(0, 3)), ...tests("formato", names.slice(3)), "eslint.config.js": "export default [];\n", ".github/workflows/ci.yml": CI("npm run lint|npm run build|npm test|npm publish"), ".github/dependabot.yml": "version: 2\n", "SECURITY.md": "# Segurança\n", "CONTRIBUTING.md": "# Contribuindo\n" } : {}),
});
const agent: Files = {
  "README.md": "# leitor-de-editais\n\nAgente que lê editais públicos e aponta prazos e exigências com a página de origem.\n\n## Por que existe\n\nO problema é o tempo que pequenas associações gastam para descobrir se podem participar.\nFeito para equipes de associações comunitárias.\n\n## Como rodar\n\n```sh\npip install -r requirements.txt\npython src/app.py\n```\n\n## Limitações\n\nA leitura pode errar; confira sempre a página citada.\n",
  "AGENTS.md": "# AGENTS\n\nEspecifique o caso antes de alterar o extrator.\n", "requirements.txt": "anthropic==0.80.0\nfastapi==0.120.0\npytest==8.4.0\n", LICENSE: MIT, ".gitignore": ".env\n",
  "src/app.py": "import os\nfrom leitor import extrair\n\nMODEL = os.getenv('MODEL')\n\ndef main():\n    return extrair('edital.pdf', max_tokens=800)\n", "src/leitor.py": "import logging\n\nlogger = logging.getLogger(__name__)\nresponse_cache = {}\n\ndef extrair(caminho, max_tokens):\n    try:\n        return response_cache[caminho]\n    except KeyError as erro:\n        logger.info('sem cache: %s', erro)\n        return {'caminho': caminho, 'max_tokens': max_tokens}\n",
  "src/prazo.py": "def prazo(texto):\n    return texto.split('/')\n", "src/citacao.py": "def citacao(pagina):\n    return {'pagina': pagina}\n", "src/formato.py": "def formato(item):\n    return str(item)\n", "tests/test_leitor.py": "from src.leitor import extrair\n\ndef test_extrair():\n    assert extrair('a', 10)['max_tokens'] == 10\n",
  ...adr(1, "Citar a página de origem"), ...adr(2, "Limite de tokens por edital"), ...adr(3, "Revisão humana obrigatória"),
};
const promise: Files = { "README.md": `# nova-aurora\n\nA plataforma definitiva que transforma a vida de comunidades inteiras com inteligência artificial responsável.\n\n## Propósito\n\nO problema que resolvemos é a desigualdade.\nFeita para comunidades vulneráveis.\n\n## Resultados medidos\n\nAjudamos 12000 famílias.\n\n${"Nossa visão é ampla, humana e regenerativa. ".repeat(70)}\n`, LICENSE: MIT };

const REPOS: Record<string, DemoRepo[]> = {
  "demo-ana": [
    { name: "horta-do-bairro", description: "Escala de cuidado para hortas urbanas mantidas por vizinhos", versions: [hortaBase, hortaBetter], people: [["demo-ana", 64], ["demo-bia", 21]], language: "TypeScript", stars: 12, daysAgo: 3, topics: ["comunidade"] },
    { name: "medidas-de-campo", description: "Conversão de unidades de irrigação", versions: [lib("medidas-de-campo", "Biblioteca pequena que converte unidades de irrigação usadas em recomendações técnicas.", ["litros", "hectares", "vazao", "rotulo", "arredonda"], true)], people: [["demo-ana", 90]], language: "TypeScript", stars: 31, daysAgo: 20 },
    { name: "leitor-de-editais", description: "Agente que lê editais e cita a página de origem", versions: [agent], people: [["demo-ana", 38]], language: "Python", stars: 4, daysAgo: 9, topics: ["comunidade", "ia"] },
    { name: "atlas-interno", description: "Projeto privado de demonstração", versions: [{ ...hortaBase, "README.md": "# Atlas interno\n\nFerramenta interna que reúne medições de campo para a equipe técnica.\n" }], people: [["demo-ana", 15]], private: true, language: "TypeScript", daysAgo: 1 },
    { name: "framework-popular", description: "Fork para estudo", versions: [lib("framework-popular", "Framework de terceiros.", ["a1", "b1", "c1", "d1"], true)], people: [["outra-pessoa", 900]], fork: true, language: "TypeScript", stars: 0, daysAgo: 200 },
  ],
  "demo-bia": [
    { name: "rotulos-legiveis", description: "Formata rótulos de alimentos para leitura fácil", versions: [lib("rotulos-legiveis", "Biblioteca que reescreve rótulos de alimentos em frases curtas para leitura fácil.", ["porcao", "caloria", "sodio", "frase", "contraste"], true)], people: [["demo-bia", 70]], language: "TypeScript", stars: 8, daysAgo: 12 },
    { name: "agenda-de-visitas", description: "Organiza visitas técnicas", versions: [{ ...hortaBase, "README.md": hortaBase["README.md"]!.replace("Horta do Bairro", "Agenda de visitas").replace("hortas urbanas mantidas por vizinhos", "visitas técnicas a comunidades rurais") }], people: [["demo-bia", 44]], language: "TypeScript", daysAgo: 40 },
  ],
  "demo-caio": [
    { name: "calendario-lunar", description: "Datas de plantio", versions: [lib("calendario-lunar", "Biblioteca que calcula janelas de plantio a partir de uma data.", ["fase", "janela", "data", "texto", "escala"], false)], people: [["demo-caio", 33]], language: "TypeScript", stars: 2100, daysAgo: 60 },
    { name: "nova-aurora", description: "A plataforma definitiva", versions: [promise], people: [["demo-caio", 5]], daysAgo: 30 },
  ],
};
export const DEMO_PEOPLE: GhUser[] = [
  { id: 900001, login: "demo-ana", name: "Ana (demonstração)", avatarUrl: null, bio: "Perfil fictício. Ferramentas para hortas e associações." },
  { id: 900002, login: "demo-bia", name: "Bia (demonstração)", avatarUrl: null, bio: "Perfil fictício. Informação fácil de ler." },
  { id: 900003, login: "demo-caio", name: "Caio (demonstração)", avatarUrl: null, bio: "Perfil fictício. Experimentos de calendário." },
];

export class DemoGitHub implements GitHubSource {
  #at = new Map<string, number>();
  #find(full: string): { owner: string; r: DemoRepo; i: number } {
    const [owner = "", name] = full.split("/");
    const i = REPOS[owner.toLowerCase()]?.findIndex((r) => r.name === name) ?? -1;
    if (i < 0) throw new AppError(404, "github_not_found", "Este ambiente é uma demonstração e só conhece perfis fictícios. Experimente demo-ana.", "This is a demo environment and only knows fictional profiles. Try demo-ana.");
    return { owner: owner.toLowerCase(), r: REPOS[owner.toLowerCase()]![i]!, i };
  }
  #files(full: string) { const { r } = this.#find(full); return r.versions[Math.min(this.#at.get(full) ?? 0, r.versions.length - 1)]!; }
  /** Simula um novo commit; devolve false quando não há versão seguinte. */
  advance(full: string): boolean { const { r } = this.#find(full); const n = (this.#at.get(full) ?? 0) + 1; if (n >= r.versions.length) return false; this.#at.set(full, n); return true; }
  async user(login: string) { const u = DEMO_PEOPLE.find((p) => p.login === login.toLowerCase()); if (!u) this.#find(`${login}/`); return u!; }
  #repo(owner: string, r: DemoRepo, i: number): GhRepo {
    const day = (n: number) => new Date(Math.floor(Date.now() / 86_400_000 - n) * 86_400_000).toISOString();
    return { id: 910000 + DEMO_PEOPLE.findIndex((p) => p.login === owner) * 100 + i, fullName: `${owner}/${r.name}`, owner, url: `https://github.com/${owner}/${r.name}`, description: r.description, isPrivate: !!r.private, isFork: !!r.fork, archived: false, stars: r.stars ?? 0, licenseSpdx: null, topics: r.topics ?? [], homepage: null, createdAt: day(r.daysAgo + 300), pushedAt: day(r.daysAgo), language: r.language ?? null, defaultBranch: "main", sizeKb: 100 };
  }
  async repos(login: string) { const o = login.toLowerCase(); return (REPOS[o] ?? []).map((r, i) => this.#repo(o, r, i)).filter((r) => !r.isPrivate); }
  privateRepos(login: string): GhRepo[] { const o = login.toLowerCase(); return (REPOS[o] ?? []).map((r, i) => this.#repo(o, r, i)).filter((r) => r.isPrivate); }
  async repo(full: string) { const { owner, r, i } = this.#find(full); return this.#repo(owner, r, i); }
  async head(full: string) { return createHash("sha1").update(full + JSON.stringify(this.#files(full))).digest("hex"); }
  async history(full: string, deep: boolean): Promise<History> {
    const { r } = this.#find(full);
    const h: History = { contributors: r.people.map(([login, contributions]) => ({ login, contributions, bot: false })) };
    if (deep) { h.releases = []; h.issues = { open: 2, closed: r.people.length > 1 ? 14 : 3, externalAuthors: r.people.length > 1 ? ["visitante-1", "visitante-2"] : [], url: `https://github.com/${full}/issues` }; h.pulls = { open: 0, merged: r.people.length > 1 ? 9 : 0, closedUnmerged: 1, externalAuthors: [], url: `https://github.com/${full}/pulls` }; }
    return h;
  }
  async external(login: string): Promise<ExternalWork[]> { return login.toLowerCase() === "demo-bia" ? [{ repository: "demo-ana/horta-do-bairro", mergedPulls: 9, url: "https://github.com/demo-ana/horta-do-bairro/pulls" }] : []; }
  async tarball(full: string, _sha: string, signal: AbortSignal) { signal.throwIfAborted(); await new Promise((r) => setTimeout(r, Number(process.env.SKY_DEMO_DELAY_MS ?? 250))); return makeTar(this.#files(full)); }
}
export function makeTar(files: Files): Buffer {
  const parts: Buffer[] = [];
  for (const [name, body] of Object.entries(files)) {
    const data = Buffer.from(body), h = Buffer.alloc(512);
    h.write(`demo-sha/${name}`, 0, 100); h.write("0000644\0", 100); h.write(data.length.toString(8).padStart(11, "0"), 124); h.write("0", 156); h.write("ustar\0", 257);
    const pad = Buffer.alloc(Math.ceil(data.length / 512) * 512); data.copy(pad); parts.push(h, pad);
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
}
