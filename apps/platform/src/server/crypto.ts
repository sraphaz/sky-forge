import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const hmac = (key: string | Buffer, body: string) => createHmac("sha256", key).update(body).digest("hex");
export function safeEqual(a: string, b: string) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }

/** AES-256-GCM. O contexto (id da execução) entra como dado autenticado: um relatório não pode ser trocado por outro. */
export function seal(key: Buffer, plain: string, context: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(context));
  return "sealed:" + Buffer.concat([iv, c.update(plain, "utf8"), c.final(), c.getAuthTag()]).toString("base64");
}
export function open(key: Buffer, value: string, context: string): string {
  if (!value.startsWith("sealed:")) return value;
  const b = Buffer.from(value.slice(7), "base64");
  const d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12)).setAAD(Buffer.from(context)).setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString("utf8");
}
