import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gunzipSync } from "node:zlib";

export interface FileEntry { path: string; size: number; text: string | null }
export interface History {
  contributors?: { login: string; contributions: number; bot: boolean }[];
  releases?: { tag: string; publishedAt: string | null; url: string }[];
  issues?: { open: number; closed: number; externalAuthors: string[]; url: string };
  pulls?: { open: number; merged: number; closedUnmerged: number; externalAuthors: string[]; url: string };
}
export interface RepoFacts {
  fullName: string; url: string; description: string | null; isPrivate: boolean; isFork: boolean; archived: boolean;
  stars: number; licenseSpdx: string | null; topics: string[]; homepage: string | null;
  createdAt: string | null; pushedAt: string | null; history?: History;
}
export interface SnapshotLimits { maxArchiveBytes: number; maxFiles: number; maxTextFileBytes: number }
export const DEFAULT_LIMITS: SnapshotLimits = { maxArchiveBytes: 200 * 1024 * 1024, maxFiles: 20_000, maxTextFileBytes: 400 * 1024 };

/** Conteúdo gerado ou de terceiros: entra no inventário, nunca nos critérios de código. */
export const VENDORED = /(^|\/)(node_modules|\.tmp|tmp|\.obsidian|\.yarn|bower_components|vendor|third_party|dist|build|out|target|\.next|\.astro|\.dart_tool|coverage|Pods|__pycache__|\.venv|venv)\/|\.min\.(js|css)$|\.(g|freezed)\.dart$|\.generated\.|_pb2\.py$|\.pb\.go$|\.designer\.cs$|\/Migrations\//i;
export const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|astro|py|rb|go|rs|java|kt|kts|cs|php|dart|swift|c|h|cc|cpp|hpp|ex|exs|scala|sh|ps1|psm1|sql|html|css|scss|md|mdx|rst|txt|adoc|ya?ml|json|toml|lock|xml|csproj|gradle|cfg|ini|env|example|tf|cedar|c4|gitignore|dockerignore|mod|sum|properties|editorconfig)$/i;
export const TEXT_NAME = /(^|\/)(Dockerfile|Makefile|LICENSE|LICENCE|COPYING|NOTICE|CODEOWNERS|Gemfile|Procfile|\.env[^/]*|\.gitignore|\.eslintrc|\.prettierrc|README|CHANGELOG|SECURITY)$/i;

export class Snapshot {
  facts: RepoFacts;
  commit: string;
  files: Map<string, FileEntry>;
  truncated: boolean;
  /** Só parte dos arquivos teve o texto lido; os demais entram com caminho e tamanho. */
  partial: boolean;
  #lines = new Map<string, string[]>();
  constructor(facts: RepoFacts, commit: string, files: Iterable<FileEntry>, truncated = false, partial = false) {
    this.facts = facts;
    this.commit = commit;
    this.files = new Map([...files].sort((a, b) => (a.path < b.path ? -1 : 1)).map((f) => [f.path, f]));
    this.truncated = truncated;
    this.partial = partial;
  }
  /** Arquivos próprios do projeto (sem código de terceiros nem gerado). */
  get own(): FileEntry[] { return [...this.files.values()].filter((f) => !VENDORED.test(f.path)); }
  get vendored(): FileEntry[] { return [...this.files.values()].filter((f) => VENDORED.test(f.path)); }
  find(re: RegExp): FileEntry[] { return this.own.filter((f) => re.test(f.path)); }
  text(path: string): string { return this.files.get(path)?.text ?? ""; }
  lines(path: string): string[] {
    let l = this.#lines.get(path);
    if (!l) this.#lines.set(path, (l = this.text(path).split(/\r?\n/)));
    return l;
  }
  hash(path: string): string | undefined {
    const t = this.files.get(path)?.text;
    return t == null ? undefined : createHash("sha256").update(t).digest("hex");
  }
  /** Identifica cópias do mesmo conteúdo, independentemente do nome do repositório. */
  get fingerprint(): string {
    const h = createHash("sha256");
    for (const f of this.own) if (f.text != null) h.update(createHash("sha256").update(f.path + "\0" + f.text).digest());
    return h.digest("hex");
  }
}

function toEntry(path: string, data: Buffer, limits: SnapshotLimits): FileEntry {
  const isText = (TEXT_EXT.test(path) || TEXT_NAME.test(path)) && data.length <= limits.maxTextFileBytes && !data.subarray(0, 8000).includes(0);
  return { path, size: data.length, text: isText ? data.toString("utf8").replace(/^\uFEFF/, "") : null };
}

/**
 * Lê o tar.gz do GitHub em memória. Nada é gravado nem executado; links simbólicos são ignorados,
 * então um repositório malicioso não consegue alcançar o disco do servidor.
 */
export function readTarball(gz: Buffer, limits: SnapshotLimits = DEFAULT_LIMITS): { files: FileEntry[]; truncated: boolean } {
  const tar = gunzipSync(gz, { maxOutputLength: limits.maxArchiveBytes });
  const files: FileEntry[] = [];
  let off = 0;
  let longPath: string | null = null;
  const str = (a: number, b: number) => tar.toString("utf8", off + a, off + b).replace(/\0.*$/s, "");
  while (off + 512 <= tar.length) {
    if (tar[off] === 0) break;
    const size = parseInt(str(124, 136).trim() || "0", 8);
    if (!Number.isFinite(size) || size < 0) throw new Error("tar inválido");
    const type = String.fromCharCode(tar[off + 156] ?? 0);
    const prefix = str(345, 500);
    const name = longPath ?? (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
    const data = tar.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === "x") { longPath = /\d+ path=([^\n]+)\n/.exec(data.toString("utf8"))?.[1] ?? null; continue; }
    if (type === "L") { longPath = data.toString("utf8").replace(/\0.*$/s, ""); continue; }
    longPath = null;
    if (type !== "0" && type !== "\0") continue;
    const path = name.split("/").slice(1).join("/");   // o GitHub prefixa tudo com <repo>-<sha>/
    if (!path || path.split("/").includes("..")) continue;
    if (files.length >= limits.maxFiles) return { files, truncated: true };
    files.push(toEntry(path, data, limits));
  }
  return { files, truncated: false };
}

export function readDirectory(root: string, limits: SnapshotLimits = DEFAULT_LIMITS): { files: FileEntry[]; truncated: boolean } {
  const files: FileEntry[] = [];
  const walk = (dir: string): boolean => {
    for (const name of readdirSync(dir).sort()) {
      // Dependências instaladas não são o projeto e esgotariam o limite de arquivos antes do código.
      if (name === ".git" || name === "node_modules") continue;
      const abs = join(dir, name);
      const st = lstatSync(abs);
      if (st.isDirectory()) { if (!walk(abs)) return false; }
      else if (st.isFile()) {
        if (files.length >= limits.maxFiles) return false;
        const path = relative(root, abs).split(sep).join("/");
        files.push(st.size > limits.maxTextFileBytes ? { path, size: st.size, text: null } : toEntry(path, readFileSync(abs), limits));
      }
    }
    return true;
  };
  return { truncated: !walk(root), files };
}

export function localFacts(fullName: string, over: Partial<RepoFacts> = {}): RepoFacts {
  return { fullName, url: `https://github.com/${fullName}`, description: null, isPrivate: false, isFork: false, archived: false, stars: 0,
    licenseSpdx: null, topics: [], homepage: null, createdAt: null, pushedAt: null, ...over };
}
