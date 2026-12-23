// Cópia consistente do banco com o servidor no ar, já conferida. Uso: node scripts/backup.mjs [pasta] [quantas guardar]
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
const from = resolve(process.env.SKY_DB_PATH ?? "/data/skyforge.db"), dir = resolve(process.argv[2] ?? join(dirname(from), "copias")), keep = Number(process.argv[3] ?? 14);
mkdirSync(dir, { recursive: true });
const name = `skyforge-${new Date().toISOString().replace(/[:.]/g, "-")}.db`, tmp = join(dir, `.${name}`);
const db = new DatabaseSync(from, { readOnly: true }); db.prepare("VACUUM INTO ?").run(tmp);
const copy = new DatabaseSync(tmp, { readOnly: true }), ok = copy.prepare("PRAGMA integrity_check").get().integrity_check, count = (d, t) => d.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
const users = count(copy, "users"), runs = count(copy, "assessment_runs"); copy.close(); db.close();
if (ok !== "ok") { rmSync(tmp); console.error(`Cópia recusada: ${ok}`); process.exit(1); }
renameSync(tmp, join(dir, name));   // só ganha o nome final depois de conferida
for (const f of readdirSync(dir).filter((x) => /^skyforge-.*\.db$/.test(x)).sort().slice(0, -Math.max(1, keep))) rmSync(join(dir, f));
console.log(`Cópia pronta: ${join(dir, name)} (${users} contas, ${runs} análises)`);
