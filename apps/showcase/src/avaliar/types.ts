import type { ReadEvent } from "../../../../packages/engine/src/reader/portfolio.ts";
export type { Portfolio, ProjectResult, Totals } from "../../../../packages/engine/src/reader/portfolio.ts";
export type FromWorker = ReadEvent | { type: "done" } | { type: "error"; message: string };
