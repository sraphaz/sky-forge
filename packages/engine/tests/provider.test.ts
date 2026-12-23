import assert from "node:assert/strict";
import { test } from "node:test";
import { AnthropicProvider, ProviderError, outputSchema } from "../src/semantic.ts";

const req = { system: "s", user: "u", schema: outputSchema, maxOutputTokens: 4000, signal: new AbortController().signal };
async function reply(status: number, body: unknown) {
  const real = globalThis.fetch; let sent: Record<string, any> = {};
  globalThis.fetch = (async (_: unknown, i: RequestInit) => { sent = JSON.parse(String(i.body)); return Response.json(body, { status }); }) as typeof fetch;
  try { return { out: await new AnthropicProvider("k", "m").complete(req).catch((e: unknown) => e), sent }; } finally { globalThis.fetch = real; }
}
const usage = { input_tokens: 10, output_tokens: 5 };

test("provedor: pedido segue as regras atuais da API e ignora os blocos de raciocínio", async () => {
  const { out, sent } = await reply(200, { stop_reason: "end_turn", usage, content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"results":[]}' }] });
  assert.deepEqual(out, { json: { results: [] }, inputTokens: 10, outputTokens: 5 });
  for (const k of ["tool_choice", "tools", "temperature", "thinking"]) assert.equal(k in sent, false, k);
  assert.equal(sent.output_config.format.type, "json_schema");
  assert.doesNotMatch(JSON.stringify(sent.output_config.format.schema), /"(minimum|maximum|maxItems|multipleOf|oneOf)"/);
});
test("provedor: resposta cortada tenta de novo; recusa e pedido inválido não", async () => {
  const cut = (await reply(200, { stop_reason: "max_tokens", usage, content: [] })).out as ProviderError; assert.ok(cut instanceof ProviderError && cut.retryable && cut.used?.outputTokens === 5, "a parte cobrada entra na conta");
  const no = (await reply(200, { stop_reason: "refusal", usage, content: [] })).out as ProviderError; assert.ok(no instanceof ProviderError && !no.retryable);
  const bad = (await reply(400, { error: { type: "invalid_request_error" } })).out as ProviderError; assert.ok(!bad.retryable); assert.match(bad.message, /invalid_request_error/);
});
