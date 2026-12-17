import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/crypto";
import { hashPassword } from "@/modules/auth/password";

/**
 * "Continuar com o Google" (OAuth 2.0 + OpenID Connect, fluxo com código e PKCE).
 * PENDENTE até configurar no Vercel: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e APP_URL.
 * Endereço de retorno a cadastrar no Google Cloud: `${APP_URL}/api/auth/google/callback`.
 *
 * Regras:
 * - só e-mail confirmado pelo Google entra;
 * - contas de administrador NÃO entram pelo Google (continuam com e-mail e senha);
 * - conta nova nasce sem empresa: a pessoa informa o CNPJ em /cadastro/empresa antes de comprar.
 */
// GOOGLE_OAUTH_BASE só serve para testes locais com um servidor simulado; em produção fica vazio.
const MOCK = (process.env.GOOGLE_OAUTH_BASE ?? "").trim().replace(/\/$/, "");
const AUTH = MOCK ? `${MOCK}/o/oauth2/v2/auth` : "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = MOCK ? `${MOCK}/token` : "https://oauth2.googleapis.com/token";
const USERINFO = MOCK ? `${MOCK}/v1/userinfo` : "https://openidconnect.googleapis.com/v1/userinfo";

export function googleConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  const base = (process.env.APP_URL ?? "").trim().replace(/\/$/, "");
  return { clientId, clientSecret, redirectUri: `${base}/api/auth/google/callback`, configured: !!(clientId && clientSecret && base) };
}
export const isGoogleConfigured = () => googleConfig().configured;

/** state + verificador PKCE guardados em cookie httpOnly até o retorno do Google. */
export function newGoogleFlow() {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { state, verifier, challenge };
}

export function googleAuthUrl(state: string, challenge: string) {
  const c = googleConfig();
  const u = new URL(AUTH);
  u.search = new URLSearchParams({
    client_id: c.clientId, redirect_uri: c.redirectUri, response_type: "code", scope: "openid email profile",
    state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account", access_type: "online",
  }).toString();
  return u.toString();
}

export type GoogleProfile = { sub: string; email: string; name: string };

/** Troca o código pelo token e lê o perfil direto do Google (servidor a servidor). */
export async function fetchGoogleProfile(code: string, verifier: string): Promise<GoogleProfile> {
  const c = googleConfig();
  const tr = await fetch(TOKEN, {
    method: "POST", signal: AbortSignal.timeout(15_000), cache: "no-store",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: c.redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
  }).catch(() => null);
  const tj = (await tr?.json().catch(() => null)) as { access_token?: string; error?: string; error_description?: string } | null;
  if (!tr?.ok || !tj?.access_token) {
    console.error("google.token", tr?.status, tj?.error, tj?.error_description);
    throw new AppError("GOOGLE_TOKEN", "Não foi possível concluir o login com o Google. Tente de novo.", 502);
  }
  const ur = await fetch(USERINFO, { headers: { authorization: `Bearer ${tj.access_token}`, accept: "application/json" }, signal: AbortSignal.timeout(15_000), cache: "no-store" }).catch(() => null);
  const u = (await ur?.json().catch(() => null)) as { sub?: string; email?: string; email_verified?: boolean | string; name?: string; given_name?: string } | null;
  if (!ur?.ok || !u?.sub || !u.email) throw new AppError("GOOGLE_PROFILE", "Não foi possível ler os dados da conta Google.", 502);
  if (!(u.email_verified === true || u.email_verified === "true")) throw new AppError("GOOGLE_UNVERIFIED", "O e-mail dessa conta Google não está confirmado. Use outra conta ou entre com e-mail e senha.", 403);
  return { sub: u.sub, email: u.email.trim().toLowerCase(), name: (u.name || u.given_name || u.email.split("@")[0]).trim().slice(0, 120) };
}

/**
 * Entra (ou cria a conta) a partir do perfil do Google.
 * Retorna o usuário e a empresa ativa (null quando ainda falta informar o CNPJ).
 */
export async function signInWithGoogle(p: GoogleProfile): Promise<{ userId: string; companyId: string | null; needsCompany: boolean }> {
  let user = await db.user.findUnique({ where: { googleSub: p.sub }, include: { adminRole: true, memberships: { include: { company: true } } } })
    ?? await db.user.findUnique({ where: { email: p.email }, include: { adminRole: true, memberships: { include: { company: true } } } });

  if (user?.adminRole) throw new AppError("GOOGLE_ADMIN", "Contas do painel administrativo entram só com e-mail e senha.", 403);
  if (user && !user.isActive) throw new AppError("INACTIVE", "Usuário desativado. Fale com o comercial.", 403);
  if (user && user.memberships.length > 0 && user.memberships.every((m) => m.company.status === "BLOCKED")) throw new AppError("COMPANY_BLOCKED", "O acesso desta empresa está bloqueado. Fale com o comercial.", 403);

  if (!user) {
    // conta nova: senha aleatória inutilizável (pode criar uma depois em "Esqueci minha senha")
    user = await db.user.create({
      data: { email: p.email, name: p.name, googleSub: p.sub, emailVerifiedAt: new Date(), passwordHash: await hashPassword(randomToken(32)) },
      include: { adminRole: true, memberships: { include: { company: true } } },
    });
    await db.auditLog.create({ data: { action: "user.google_signup", entity: "User", entityId: user.id, actorId: user.id } });
  } else if (user.googleSub !== p.sub) {
    // vincula a conta Google ao cadastro existente (o Google confirmou que o e-mail é dessa pessoa)
    const wasUnverified = !user.emailVerifiedAt;
    await db.user.update({
      where: { id: user.id },
      // e-mail nunca confirmado: quem criou a senha pode não ser o dono do e-mail → a senha antiga deixa de valer
      data: { googleSub: p.sub, emailVerifiedAt: user.emailVerifiedAt ?? new Date(), ...(wasUnverified ? { passwordHash: await hashPassword(randomToken(32)) } : {}) },
    });
    if (wasUnverified) {
      // e encerra as sessões antigas; a empresa segue a liberação normal de e-mail confirmado
      await db.session.deleteMany({ where: { userId: user.id } });
      const { activateAfterEmailVerification } = await import("@/modules/companies/register");
      await activateAfterEmailVerification(user.id);
    }
    await db.auditLog.create({ data: { action: "user.google_link", entity: "User", entityId: user.id, actorId: user.id } });
  }
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
  const active = user.memberships.find((m) => m.company.status !== "BLOCKED") ?? null;
  return { userId: user.id, companyId: active?.companyId ?? null, needsCompany: user.memberships.length === 0 };
}
