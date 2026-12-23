import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export type Row = Record<string, any>;
export class Db {
  raw: DatabaseSync;
  #depth = 0;
  constructor(path: string, migrationsDir: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.raw = new DatabaseSync(path);
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    this.raw.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
    for (const f of readdirSync(migrationsDir).filter((x) => x.endsWith(".sql")).sort()) {
      if (this.get("SELECT 1 FROM schema_migrations WHERE name = ?", f)) continue;
      this.tx(() => { this.raw.exec(readFileSync(join(migrationsDir, f), "utf8")); this.run("INSERT INTO schema_migrations VALUES (?, ?)", f, now()); });
    }
  }
  get<T = Row>(sql: string, ...p: SQLInputValue[]): T | undefined { return this.raw.prepare(sql).get(...p) as T | undefined; }
  all<T = Row>(sql: string, ...p: SQLInputValue[]): T[] { return this.raw.prepare(sql).all(...p) as T[]; }
  run(sql: string, ...p: SQLInputValue[]) { const r = this.raw.prepare(sql).run(...p); return { changes: Number(r.changes), id: Number(r.lastInsertRowid) }; }
  /** Transação de escrita. Síncrona de propósito: nada de rede acontece com o banco travado. */
  tx<T>(fn: () => T): T {
    if (this.#depth) return fn();
    this.raw.exec("BEGIN IMMEDIATE");
    this.#depth++;
    try { const r = fn(); this.raw.exec("COMMIT"); return r; } catch (e) { this.raw.exec("ROLLBACK"); throw e; } finally { this.#depth--; }
  }
}
export const now = () => new Date().toISOString();
export const later = (ms: number) => new Date(Date.now() + ms).toISOString();
export const DAY = 86_400_000;
