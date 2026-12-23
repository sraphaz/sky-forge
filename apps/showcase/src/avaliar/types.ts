import type { Role } from "../../../../packages/engine/src/recognition.ts";
import type { Assessment, Confidence } from "../../../../packages/engine/src/types.ts";
import type { TierId } from "../../../../packages/ui/src/card.ts";
export interface ProjectResult { name: string; url: string; description: string | null; role: Role; share: number | null; assessment: Assessment }
export interface Totals { competences: { id: string; score: number; projects: number; confidence: Confidence }[]; level: number; tier: TierId | string; xp: number; floor: number; next: number | null; achievements: { name: string; rule: string; project: string | null }[]; evidence: number }
export interface ProfileInfo { login: string; name: string; avatarUrl: string; forks: number; total: number; others: number; projects: string[] }
export type FromWorker =
  | ({ type: "profile" } & ProfileInfo) | { type: "reading"; project: string; done: number; total: number } | { type: "project"; project: ProjectResult; totals: Totals }
  | { type: "skipped"; project: string; reason: string } | { type: "partial"; message: string } | { type: "done" } | { type: "error"; message: string };
export interface Portfolio { info: ProfileInfo; projects: ProjectResult[]; totals: Totals; at: number; note?: string }
