import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Snapshot, assess, loadMethodology, localFacts, type Assessment, type Depth, type ModelProvider, type ModelResponse, type RepoFacts, type RunOptions } from "../src/index.ts";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const methodology = loadMethodology(ROOT);
export const NOW = new Date("2026-12-23T12:00:00Z");
export const solo = (login = "ana") => [{ login, contributions: 40, bot: false }];
export function snap(files: Record<string, string>, facts: Partial<RepoFacts> = {}, name = "ana/projeto") {
  return new Snapshot(localFacts(name, { pushedAt: "2026-12-01T00:00:00Z", history: { contributors: solo(), releases: [] }, ...facts }), "a".repeat(40),
    Object.entries(files).map(([path, text]) => ({ path, size: Buffer.byteLength(text), text })));
}
export const run = (files: Record<string, string>, depth: Depth = "index", facts: Partial<RepoFacts> = {}, o: Partial<RunOptions> = {}): Promise<Assessment> =>
  assess(snap(files, facts), { methodology, depth, now: NOW, ...o });
export const crit = (a: Assessment, id: string) => a.criteria.find((c) => c.criterionId === id)!;
export const dim = (a: Assessment, id: string) => a.dimensions.find((d) => d.dimension === id)!;
export class FakeModel implements ModelProvider {
  readonly model = "claude-sonnet-5-6";
  calls = 0;
  reply: (user: string, call: number) => unknown;
  constructor(reply: (user: string, call: number) => unknown) { this.reply = reply; }
  async complete(req: { user: string }): Promise<ModelResponse> { const json = await this.reply(req.user, this.calls++); return { json, inputTokens: 1000, outputTokens: 200 }; }
}

const mod = (n: string) => `/** Converte ${n}. */\nexport function ${n}(value: number): number {\n  if (!Number.isFinite(value)) throw new RangeError("valor inválido");\n  return value * 2;\n}\n`;
const spec = (n: string) => `import { test } from "node:test";\nimport assert from "node:assert";\nimport { ${n} } from "../src/${n}.ts";\ntest("${n}", () => { assert.equal(${n}(2), 4); assert.throws(() => ${n}(NaN)); });\n`;
const MIT = "MIT License\n\nPermission is hereby granted, free of charge, to any person";
const readmeGood = `# Medidas\n\nBiblioteca pequena que converte unidades de irrigação para agricultores que recebem recomendações em unidades diferentes.\n\n## Por que existe\n\nO problema que motivou o projeto foi o erro de conversão feito à mão no campo.\nFeita para agricultores familiares.\n\n## Instalação\n\n\`\`\`sh\nnpm install medidas\n\`\`\`\n\n## Uso\n\nVeja [o exemplo](examples/basico.ts) e o [histórico](CHANGELOG.md).\n\n## Limitações\n\nNão cobre unidades regionais antigas.\n`;
const ci = `on:\n  push:\n    paths: ["src/**"]\nconcurrency:\n  group: ci\n  cancel-in-progress: true\njobs:\n  test:\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          cache: npm\n      - run: npm run lint\n      - run: npm run build\n      - run: npm test\n`;

const small: Record<string, string> = {
  "README.md": readmeGood, LICENSE: MIT, "CHANGELOG.md": "# Changelog\n## 1.2.0\n## 1.1.0\n## 1.0.0\n", "examples/basico.ts": "import { litros } from 'medidas';\n",
  "package.json": JSON.stringify({ name: "medidas", version: "1.2.0", scripts: { build: "tsc", test: "node --test", lint: "eslint ." }, devDependencies: { typescript: "5.9.0", eslint: "9.0.0" } }),
  "package-lock.json": JSON.stringify({ packages: { "": {}, "node_modules/typescript": { version: "5.9.0" } } }), "tsconfig.json": "{}", "eslint.config.js": "export default [];", ".gitignore": ".env\nnode_modules\n",
  ".github/workflows/ci.yml": ci, ...Object.fromEntries(["litros", "hectares", "vazao"].flatMap((n) => [[`src/${n}.ts`, mod(n)], [`tests/${n}.test.ts`, spec(n)]])),
};
const popular: Record<string, string> = { "README.md": "# FastThing\n", "package.json": JSON.stringify({ name: "fastthing", dependencies: { express: "4.0.0" } }), ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`src/m${i}.js`, `module.exports = function m${i}(a) { try { return a() } catch (e) {} }\n`])) };
const community: Record<string, string> = {
  "README.md": "# Horta do Bairro\n\nAplicativo comunitário que organiza a escala de cuidado de hortas urbanas mantidas por vizinhos.\n\n## Propósito\n\nO problema que o projeto resolve é a perda de canteiros por falta de combinação.\nFeito para moradores do bairro.\n\n## Como rodar\n\n```sh\nnpm install\n```\n",
  LICENSE: MIT, "package.json": JSON.stringify({ name: "horta", dependencies: { fastify: "5.0.0", react: "19.0.0" } }), "package-lock.json": "{}",
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`src/${i % 2 ? "web" : "api"}/parte${i}.tsx`, `export const Parte${i} = () => <label htmlFor="x${i}">Canteiro</label>;\n`])),
};
/** Casos de referência da seção 18 da missão. São fixtures sintéticas, não avaliações de projetos reais. */
export const CASES: Record<string, { files: Record<string, string>; facts?: Partial<RepoFacts> }> = {
  smallExcellent: { files: small },
  popularUndocumented: { files: popular, facts: { stars: 48_000, history: { contributors: [...solo(), ...Array.from({ length: 30 }, (_, i) => ({ login: `p${i}`, contributions: 3, bot: false }))], releases: [] } } },
  sociallyRelevantNoAdoption: { files: community },
  simpleRealProblem: { files: { "README.md": "# renomear-notas\n\nScript que renomeia notas fiscais em PDF pela data para facilitar a entrega ao contador da família.\n\n## Uso\n\n```sh\npython renomear.py pasta\n```\n", LICENSE: MIT, "renomear.py": "import sys\n\ndef main(folder):\n    try:\n        print(folder)\n    except OSError as error:\n        raise SystemExit(str(error))\n\nmain(sys.argv[1])\n" } },
  experimental: { files: { "README.md": "# ondas\n\nExperimento de síntese sonora; prova de conceito para testar uma ideia de interface.\n", "main.py": "print('ondas')\n" } },
  collaborative: { files: { ...small, "CONTRIBUTING.md": "# Contribuindo\n", ".github/PULL_REQUEST_TEMPLATE.md": "x", ".github/CODEOWNERS": "* @ana" }, facts: { history: { contributors: [{ login: "ana", contributions: 40, bot: false }, { login: "bia", contributions: 35, bot: false }, { login: "caio", contributions: 25, bot: false }], releases: [], issues: { open: 3, closed: 40, externalAuthors: ["x1", "x2", "x3"], url: "https://github.com/ana/projeto/issues" }, pulls: { open: 1, merged: 60, closedUnmerged: 4, externalAuthors: ["x4"], url: "https://github.com/ana/projeto/pulls" } } } },
  forkNoContribution: { files: small, facts: { isFork: true, history: { contributors: [{ login: "original", contributions: 500, bot: false }], releases: [] } } },
  aiAssisted: { files: { ...small, "AGENTS.md": "# AGENTS\nEspecifique antes de implementar.\n", "CLAUDE.md": "Co-Authored-By: Claude\n" } },
  persuasiveEmpty: { files: { "README.md": `# NovaTerra\n\nA plataforma definitiva que transforma a vida de comunidades inteiras com inteligência artificial responsável.\n\n## Propósito\n\nO problema que resolvemos é a desigualdade.\nFeita para comunidades vulneráveis.\n\n## Usado por\n\n- [Prefeitura](https://example.org)\n\n## Resultados medidos\n\nAjudamos 12000 famílias.\n\n${"Nossa visão é ampla, humana e regenerativa, com impacto profundo. ".repeat(60)}`, LICENSE: MIT } },
};
