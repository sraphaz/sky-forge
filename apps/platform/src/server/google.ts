import type { Config } from "./config.ts";
import { AppError } from "./errors.ts";
import { safeEqual } from "./crypto.ts";

export interface GoogleUser { sub: string; name: string | null }
/** Entrar com o Google (OpenID Connect, código com PKCE). Pede só o nome: nada de e-mail, contatos ou arquivos. */
export class GoogleClient {
  #cfg: Config["google"]; #fetch: typeof fetch;
  constructor(cfg: Config["google"], fetchImpl: typeof fetch = fetch) { this.#cfg = cfg; this.#fetch = fetchImpl; }
  get ready() { return !!(this.#cfg.clientId && this.#cfg.clientSecret); }
  authorizeUrl(state: string, nonce: string, challenge: string, redirect: string) {
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: this.#cfg.clientId!, redirect_uri: redirect, response_type: "code", scope: "openid profile", state, nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" })}`;
  }
  /** O id_token vem direto do Google por TLS; por isso a especificação dispensa conferir a assinatura (OIDC Core 3.1.3.7). O resto é conferido. */
  async exchange(code: string, verifier: string, nonce: string, redirect: string): Promise<GoogleUser> {
    const denied = () => new AppError(401, "oauth_failed", "O Google não confirmou o login. Tente entrar de novo.", "Google did not confirm the sign-in. Try again.");
    const res = await this.#fetch("https://oauth2.googleapis.com/token", { method: "POST", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: this.#cfg.clientId!, client_secret: this.#cfg.clientSecret!, code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirect }).toString() });
    if (!res.ok) throw denied();
    let c: { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string; name?: string };
    try { c = JSON.parse(Buffer.from(((await res.json()) as { id_token: string }).id_token.split(".")[1]!, "base64url").toString("utf8")); } catch { throw denied(); }
    if (!["https://accounts.google.com", "accounts.google.com"].includes(c.iss ?? "") || c.aud !== this.#cfg.clientId || !c.exp || c.exp * 1000 < Date.now() || !c.sub || !safeEqual(c.nonce ?? "", nonce)) throw denied();
    return { sub: c.sub, name: c.name?.slice(0, 80) ?? null };
  }
}
