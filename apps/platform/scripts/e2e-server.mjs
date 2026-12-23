// Banco novo a cada rodada de testes, em qualquer sistema operacional.
import { rmSync } from "node:fs";
for (const x of ["", "-wal", "-shm"]) rmSync(`.data/e2e.db${x}`, { force: true });
await import("../dist/server/entry.mjs");
