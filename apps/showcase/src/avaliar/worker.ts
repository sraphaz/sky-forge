// Fora da thread da tela: a animação continua fluida enquanto o motor trabalha.
import rawMethod from "../../../../methodology/saf/v1.0.0.yaml?raw";
import rawProgress from "../../../../methodology/progression/v1.0.0.yaml?raw";
import { parseMethodology } from "../../../../packages/engine/src/methodology.ts";
import { UserError } from "../../../../packages/engine/src/reader/github.ts";
import { readPortfolio } from "../../../../packages/engine/src/reader/portfolio.ts";
import { parseProgression } from "../../../../packages/engine/src/recognition.ts";
import type { FromWorker } from "./types.ts";

const methodology = parseMethodology(rawMethod), progression = parseProgression(rawProgress);
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
self.onmessage = async (ev: MessageEvent<{ login: string }>) => {
  try { await readPortfolio(ev.data.login, { methodology, progression, limit: 6 }, post); post({ type: "done" }); }
  catch (e) { if (!(e instanceof UserError)) console.error(e); post({ type: "error", message: e instanceof UserError ? e.message : "Algo falhou durante a leitura. Tente de novo." }); }
};
