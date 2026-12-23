import { parse } from "yaml";
import type { FileEntry, Snapshot } from "./snapshot.ts";
import type { Classification, ProjectKind, Stage, Text, Trait } from "./types.ts";

const LANGS: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", vue: "Vue", svelte: "Svelte",
  astro: "Astro", py: "Python", rb: "Ruby", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", cs: "C#", php: "PHP", dart: "Dart", swift: "Swift",
  c: "C", cc: "C++", cpp: "C++", ex: "Elixir", exs: "Elixir", scala: "Scala", sh: "Shell", ps1: "PowerShell", psm1: "PowerShell",
};
const ext = (p: string) => p.slice(p.lastIndexOf(".") + 1).toLowerCase();
const CONFIG_FILE = /(^|\/)[^/]*\.config\.(js|ts|mjs|cjs)$|\.d\.ts$/;
export const TEST_PATH = /(^|\/)(tests?|__tests__|spec|specs|e2e|integration_test)\/|(^|\/)test_[^/]+\.py$|[._-](test|spec|tests)\.[a-z]+$|Tests?\.(cs|java|kt|php|swift)$/i;
/** Código que existe para demonstrar ou testar: não conta como implementação nem como risco. */
export const SAMPLE_PATH = /(^|\/)(fixtures?|examples?|samples?|templates?|mocks?|testdata|docs?)\//i;

export interface Dependencies { runtime: string[]; dev: string[]; unpinned: number; manifests: string[]; lockfiles: string[]; pinned: { name: string; version: string; ecosystem: string; file: string }[] }

export class Project {
  snap: Snapshot;
  source: FileEntry[];
  tests: FileEntry[];
  deps: Dependencies;
  readme: FileEntry | undefined;
  docs: FileEntry[];
  workflows: FileEntry[];
  html: FileEntry[];
  constructor(snap: Snapshot) {
    this.snap = snap;
    const code = snap.own.filter((f) => f.text != null && LANGS[ext(f.path)] && !CONFIG_FILE.test(f.path));
    this.tests = code.filter((f) => TEST_PATH.test(f.path));
    this.source = code.filter((f) => !TEST_PATH.test(f.path) && !SAMPLE_PATH.test(f.path));
    this.readme = snap.find(/^(\.github\/|docs\/)?readme(\.(md|mdx|rst|txt|adoc))?$/i).sort((a, b) => a.path.length - b.path.length)[0];
    this.docs = snap.own.filter((f) => f.text != null && /\.(md|mdx|rst|adoc)$/i.test(f.path));
    this.workflows = snap.find(/^\.github\/workflows\/.+\.ya?ml$|^\.gitlab-ci\.yml$|(^|\/)azure-pipelines[^/]*\.yml$|^\.circleci\/config\.yml$|^Jenkinsfile$/);
    this.html = snap.own.filter((f) => f.text != null && /\.(html|tsx|jsx|vue|svelte|astro|cshtml|erb)$/i.test(f.path) && !SAMPLE_PATH.test(f.path) && !TEST_PATH.test(f.path));
    this.deps = readDependencies(snap);
  }
  /** Primeira ocorrência de um padrão, com número da linha. Linhas muito longas são ignoradas (minificados e ReDoS). */
  grep(files: FileEntry[], re: RegExp, limit = 50): { path: string; line: number; text: string }[] {
    const out: { path: string; line: number; text: string }[] = [];
    for (const f of files) {
      const lines = this.snap.lines(f.path);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i]!;
        if (l.length <= 1000 && re.test(l)) { out.push({ path: f.path, line: i + 1, text: l.trim().slice(0, 240) }); if (out.length >= limit) return out; }
      }
    }
    return out;
  }
}

function readDependencies(snap: Snapshot): Dependencies {
  const d: Dependencies = { runtime: [], dev: [], unpinned: 0, manifests: [], lockfiles: [], pinned: [] };
  const add = (list: string[], name: string, version: unknown) => { list.push(name); if (!version || version === "*" || version === "latest") d.unpinned++; };
  const own = snap.own.filter((f) => !SAMPLE_PATH.test(f.path));
  for (const f of own) {
    const t = f.text;
    const base = f.path.split("/").at(-1)!;
    if (/^(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|poetry\.lock|uv\.lock|Pipfile\.lock|Cargo\.lock|go\.sum|Gemfile\.lock|composer\.lock|pubspec\.lock|packages\.lock\.json|gradle\.lockfile)$/.test(base)) d.lockfiles.push(f.path);
    if (t == null) continue;
    try {
      if (base === "package.json") {
        const j = JSON.parse(t) as Record<string, Record<string, string> | undefined>;
        const has = j.dependencies || j.devDependencies;
        if (has) d.manifests.push(f.path);
        for (const [n, v] of Object.entries(j.dependencies ?? {})) add(d.runtime, n, v);
        for (const [n, v] of Object.entries(j.devDependencies ?? {})) add(d.dev, n, v);
      } else if (base === "package-lock.json") {
        const j = JSON.parse(t) as { packages?: Record<string, { version?: string }> };
        for (const [p, v] of Object.entries(j.packages ?? {})) if (p && v.version) d.pinned.push({ name: p.split("node_modules/").at(-1)!, version: v.version, ecosystem: "npm", file: f.path });
      } else if (base === "pnpm-lock.yaml") {
        const j = parse(t, { maxAliasCount: 10 }) as { packages?: Record<string, unknown> };
        for (const k of Object.keys(j.packages ?? {})) { const m = /^\/?(@?[^@]+)@([^(]+)/.exec(k); if (m) d.pinned.push({ name: m[1]!, version: m[2]!, ecosystem: "npm", file: f.path }); }
      } else if (/^requirements[^/]*\.txt$/.test(base)) {
        d.manifests.push(f.path);
        for (const l of t.split("\n")) {
          const m = /^([A-Za-z0-9_.-]+)(\[[^\]]*\])?\s*(==|>=|~=|<=|>|<)?\s*([\w.]+)?/.exec(l.trim());
          if (!m || l.trim().startsWith("#")) continue;
          add(d.runtime, m[1]!, m[3]);
          if (m[3] === "==" && m[4]) d.pinned.push({ name: m[1]!, version: m[4], ecosystem: "PyPI", file: f.path });
        }
      } else if (base === "pyproject.toml") {
        const block = /^dependencies\s*=\s*\[([^\]]*)\]/m.exec(t)?.[1];
        d.manifests.push(f.path);
        for (const m of (block ?? "").matchAll(/"([A-Za-z0-9_.-]+)([^"]*)"/g)) add(d.runtime, m[1]!, m[2]!.trim());
      } else if (base === "go.mod") {
        d.manifests.push(f.path);
        for (const m of t.matchAll(/^\s+([\w./-]+\.[\w./-]+) v(\S+)(?!.*\/\/ indirect)$/gm)) { add(d.runtime, m[1]!, m[2]); }
      } else if (base === "Cargo.toml" || base === "pubspec.yaml") {
        d.manifests.push(f.path);
        if (base === "pubspec.yaml") {
          const j = parse(t, { maxAliasCount: 10 }) as { dependencies?: Record<string, unknown>; dev_dependencies?: Record<string, unknown> };
          for (const [n, v] of Object.entries(j.dependencies ?? {})) if (n !== "flutter") add(d.runtime, n, v ?? "*");
          for (const [n, v] of Object.entries(j.dev_dependencies ?? {})) add(d.dev, n, v ?? "*");
        } else {
          const block = /^\[dependencies\]\s*\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(t)?.[1] ?? "";
          for (const m of block.matchAll(/^([\w-]+)\s*=\s*(.+)$/gm)) add(d.runtime, m[1]!, m[2]);
        }
      } else if (/\.csproj$/.test(base)) {
        d.manifests.push(f.path);
        const test = TEST_PATH.test(f.path) || /IsTestProject>true/.test(t);
        for (const m of t.matchAll(/<PackageReference\s+Include="([^"]+)"(?:\s+Version="([^"]+)")?/g)) add(test ? d.dev : d.runtime, m[1]!, m[2] ?? "central");
      } else if (base === "pom.xml" || /^build\.gradle(\.kts)?$/.test(base) || base === "Gemfile" || base === "composer.json") {
        d.manifests.push(f.path);
        for (const m of t.matchAll(/<artifactId>([^<]+)<|(?:implementation|api)\s*\(?["']([^"']+)["']|^\s*gem ["']([^"']+)["']/gm)) d.runtime.push((m[1] ?? m[2] ?? m[3])!);
      }
    } catch { /* manifesto malformado: conta como ausente, o critério A3 aponta */ }
  }
  d.runtime = [...new Set(d.runtime)];
  d.dev = [...new Set(d.dev)];
  return d;
}

const has = (list: string[], re: RegExp) => list.some((d) => re.test(d));
const OPEN = /^(MIT|Apache-2\.0|BSD-|ISC|MPL-2\.0|GPL-|AGPL-|LGPL-|EUPL-|Unlicense|CC0|CC-BY|0BSD|Zlib)/i;

export function detectLicense(p: Project): { spdx: string | null; path: string | null } {
  const f = p.snap.find(/^(LICEN[CS]E|COPYING)(\.(md|txt))?$/i)[0];
  const t = f?.text?.slice(0, 3000) ?? "";
  const spdx = /MIT License|Permission is hereby granted, free of charge/i.test(t) ? "MIT" : /Apache License/i.test(t) ? "Apache-2.0"
    : /AFFERO GENERAL PUBLIC/i.test(t) ? "AGPL-3.0" : /LESSER GENERAL PUBLIC/i.test(t) ? "LGPL-3.0" : /GNU GENERAL PUBLIC/i.test(t) ? "GPL-3.0"
    : /Mozilla Public License/i.test(t) ? "MPL-2.0" : /Redistribution and use in source and binary/i.test(t) ? "BSD-3-Clause" : /ISC License/i.test(t) ? "ISC"
    : p.snap.facts.licenseSpdx && p.snap.facts.licenseSpdx !== "NOASSERTION" ? p.snap.facts.licenseSpdx : null;
  return { spdx, path: f?.path ?? null };
}

export function classify(p: Project, now: Date): Classification {
  const { snap, deps } = p;
  const all = [...deps.runtime, ...deps.dev];
  const reasons: Text[] = [];
  const bytes = new Map<string, number>();
  for (const f of p.source) { const l = LANGS[ext(f.path)]!; bytes.set(l, (bytes.get(l) ?? 0) + f.size); }
  const ui = p.html.length > 0 || has(all, /^(react|vue|svelte|astro|@angular\/core|flutter_test|next)$/) || snap.find(/^(.*\/)?lib\/main\.dart$/).length > 0;
  const service = has(deps.runtime, /^(express|fastify|koa|hono|@nestjs\/core|next|django|flask|fastapi|rails|Microsoft\.AspNetCore|@astrojs\/node|github\.com\/gin-gonic\/gin|actix-web|axum|laravel\/framework|spring-boot)/i)
    || snap.own.some((f) => f.text != null && /\.csproj$/.test(f.path) && /Sdk="Microsoft\.NET\.Sdk\.Web"/.test(f.text));
  const ai = has(all, /^(openai|anthropic|@anthropic-ai\/sdk|@google\/generative-ai|google-generativeai|langchain|@langchain\/|ai$|transformers|torch|tensorflow|ollama|litellm|Azure\.AI\.OpenAI|Anthropic)/i)
    || p.grep(p.source, /api\.(openai|anthropic)\.com|generativelanguage\.googleapis\.com/, 1).length > 0;
  const agentic = snap.find(/(^|\/)(AGENTS|CLAUDE)\.md$|^\.cursor\/rules\/|\.agent\.ya?ml$|^\.github\/copilot-instructions\.md$|(^|\/)SKILL\.md$/).length > 0;
  const bin = snap.own.some((f) => /(^|\/)package\.json$/.test(f.path) && !SAMPLE_PATH.test(f.path) && /"bin"\s*:/.test(f.text ?? "")) || has(deps.runtime, /^(commander|yargs|click|typer|clap|github\.com\/spf13\/cobra)$/);
  const humans = snap.facts.history?.contributors?.filter((c) => !c.bot) ?? [];
  const readme = (p.readme?.text ?? "").slice(0, 6000);
  const text = `${readme}\n${snap.facts.description ?? ""}\n${snap.facts.topics.join(" ")}`;
  const community = /comunidade|comunit[áa]ri|territ[óo]ri|community[- ](led|owned|garden|platform)|cooperativ|mutir[ãa]o|vizinhan|neighbou?rhood/i.test(text);
  const experimental = /experiment(al|o)|proof of concept|prova de conceito|\bPoC\b|prot[óo]tipo|prototype|work in progress|\bWIP\b/i.test(text.slice(0, 2500));
  const userData = service || snap.own.some((f) => /\.(sql|prisma)$/.test(f.path) && !SAMPLE_PATH.test(f.path)) || has(deps.runtime, /^(sqflite|hive|drift|prisma|@prisma\/client|mongoose|typeorm|sqlalchemy|firebase|cloud_firestore|@supabase\/supabase-js|EntityFramework|Microsoft\.EntityFrameworkCore|Npgsql)/i);

  let kind: ProjectKind;
  if (p.source.length === 0) kind = "content";
  else if (community && (service || ui)) kind = "community_platform";
  else if (experimental) kind = "experiment";
  else if (service) kind = "service";
  else if (bin) kind = "cli";
  else if (ui) kind = "application";
  else kind = p.source.every((f) => /\.(sh|ps1|psm1)$/.test(f.path)) ? "cli" : "library";
  reasons.push(kind === "content" ? { pt: "Sem código-fonte próprio identificado.", en: "No own source code identified." }
    : { pt: `Finalidade inferida de dependências, estrutura e descrição (${p.source.length} arquivos de código).`, en: `Purpose inferred from dependencies, structure and description (${p.source.length} source files).` });

  const pushed = snap.facts.pushedAt ? (now.getTime() - Date.parse(snap.facts.pushedAt)) / 86_400_000 : null;
  const stage: Stage = snap.facts.archived ? "archived" : pushed != null && pushed > 365 ? "dormant" : experimental ? "experimental"
    : (snap.facts.history?.releases?.length ?? 0) >= 2 || /["']?version["']?\s*[:=]\s*["']?[1-9]\d*\.\d/.test(snap.text("package.json") + snap.text("pyproject.toml") + snap.text("Cargo.toml")) ? "stable" : "developing";

  const traits: Trait[] = ["files"];
  const add = (t: Trait, on: boolean) => { if (on) traits.push(t); };
  add("source", p.source.length > 0);
  add("substantial", p.source.length >= 15);
  add("dependencies", deps.manifests.length > 0 && all.length > 0);
  add("runnable", service || (ui && kind !== "library"));
  add("service", service); add("ui", ui); add("ci", p.workflows.length > 0); add("ai", ai); add("agentic", agentic);
  add("public", !snap.facts.isPrivate); add("collaborative", humans.length >= 2); add("user_data", userData);
  add("open_license", OPEN.test(detectLicense(p).spdx ?? "")); add("community", community);

  const FW = /^(react|next|vue|svelte|astro|@angular\/core|express|fastify|@nestjs\/core|django|flask|fastapi|flutter|rails|tailwindcss|electron|langchain|transformers)$/;
  return { kind, stage, traits, languages: [...bytes].map(([name, b]) => ({ name, bytes: b })).sort((a, b) => b.bytes - a.bytes),
    sourceFiles: p.source.length, sourceBytes: p.source.reduce((s, f) => s + f.size, 0), testFiles: p.tests.length,
    frameworks: all.filter((d) => FW.test(d)).slice(0, 12), reasons };
}
