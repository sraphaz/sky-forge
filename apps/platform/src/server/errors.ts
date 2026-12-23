/** Erro que a pessoa pode entender e resolver. Qualquer outro vira 500 sem detalhes. */
export class AppError extends Error {
  status: number; code: string; en: string;
  constructor(status: number, code: string, pt: string, en: string) { super(pt); this.status = status; this.code = code; this.en = en; }
}
export const notFound = () => new AppError(404, "not_found", "Não encontramos essa página ou você não tem acesso a ela.", "We could not find that page, or you do not have access to it.");
export const forbidden = () => new AppError(403, "forbidden", "Sua conta não tem permissão para isso.", "Your account is not allowed to do that.");
export const signIn = () => new AppError(401, "sign_in", "Entre com o GitHub para continuar.", "Sign in with GitHub to continue.");
export const invalid = (pt: string, en: string) => new AppError(400, "invalid", pt, en);
