import * as technical from "./technical.ts";
import * as context from "./context.ts";
import type { Evaluator } from "./support.ts";

const { A1, A2, A3, A4, A5, A6, B1, B2, B3, B4, B5, C1, C2, C3, C4, C5 } = technical;
const { D1, D2, D3, D4, D5, D6, E1, E2, E3, E4, F1, F2, F3, F4, F5, G1, G2, G3, G4, H1, H2, H3 } = context;
/** Critérios semânticos puros (A7, B6, C6, G5) não têm avaliador determinístico de propósito. */
export const EVALUATORS: Readonly<Record<string, Evaluator>> = { A1, A2, A3, A4, A5, A6, B1, B2, B3, B4, B5, C1, C2, C3, C4, C5, D1, D2, D3, D4, D5, D6, E1, E2, E3, E4, F1, F2, F3, F4, F5, G1, G2, G3, G4, H1, H2, H3 };
