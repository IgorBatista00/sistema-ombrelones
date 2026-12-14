import "server-only";
import { randomBytes } from "node:crypto";
import { AppError } from "@/lib/errors";
import { hasEncryptionKey } from "@/lib/secret-box";

/**
 * Instagram API com login do Instagram (Business Login for Instagram) — só leitura de perfil e estatísticas.
 * PENDENTE até configurar: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, APP_URL e APP_ENCRYPTION_KEY.
 * Endereço de retorno a cadastrar no app da Meta: `${APP_URL}/api/admin/integracoes/instagram/callback`.
 */
const AUTH_URL = "https://www.instagram.com/oauth/authorize";
const TOKEN_URL = "https://api.instagram.com/oauth/access_token";
// INSTAGRAM_API_BASE só serve para testes locais com um servidor simulado; em produção fica vazio.
const GRAPH = process.env.INSTAGRAM_API_BASE || "https://graph.instagram.com";
const V = "v23.0";
export const IG_SCOPES = ["instagram_business_basic", "instagram_business_manage_insights"];

export function igConfig() {
  const appId = process.env.INSTAGRAM_APP_ID ?? "", appSecret = process.env.INSTAGRAM_APP_SECRET ?? "";
  const base = (process.env.APP_URL ?? "").trim().replace(/\/$/, "");
  const missing = [!appId && "INSTAGRAM_APP_ID", !appSecret && "INSTAGRAM_APP_SECRET", !base && "APP_URL", !hasEncryptionKey() && "APP_ENCRYPTION_KEY"].filter(Boolean) as string[];
  return { appId, appSecret, redirectUri: `${base}/api/admin/integracoes/instagram/callback`, missing, configured: missing.length === 0 };
}

export const newState = () => randomBytes(24).toString("base64url");
export function authorizationUrl(state: string) {
  const c = igConfig();
  const u = new URL(AUTH_URL);
  u.search = new URLSearchParams({ client_id: c.appId, redirect_uri: c.redirectUri, response_type: "code", scope: IG_SCOPES.join(","), state, enable_fb_login: "0", force_reauth: "true" }).toString();
  return u.toString();
}

interface IgError { error?: { message?: string; code?: number; error_subcode?: number; type?: string }; error_message?: string }
async function call<T>(url: string, init: RequestInit = {}, revalidate = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000), headers: { accept: "application/json", ...(init.headers ?? {}) }, ...(revalidate ? { next: { revalidate } } : { cache: "no-store" }) });
  } catch {
    throw new AppError("IG_UNAVAILABLE", "Não foi possível falar com o Instagram agora. Tente novamente em instantes.", 502);
  }
  if (res.ok) return res.json() as Promise<T>;
  const body = (await res.json().catch(() => ({}))) as IgError;
  const code = body.error?.code;
  if (code === 190 || res.status === 401) throw new AppError("IG_UNAUTHORIZED", "A autorização do Instagram expirou ou foi revogada. Conecte a conta novamente.", 401);
  if (code === 4 || code === 17 || code === 32 || code === 613 || res.status === 429) throw new AppError("IG_RATE_LIMIT", "Limite de consultas do Instagram atingido. Aguarde alguns minutos.", 429);
  if (code === 10 || code === 200) throw new AppError("IG_PERMISSION", "O Instagram não liberou estas estatísticas. Confira se a conta é Profissional (Empresa ou Criador) e se as permissões foram aceitas.", 403);
  throw new AppError("IG_ERROR", `Instagram respondeu com erro (${res.status}).`, 502);
}

export async function exchangeCode(code: string) {
  const c = igConfig();
  const short = await call<{ access_token: string; user_id: number | string }>(TOKEN_URL, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.appId, client_secret: c.appSecret, grant_type: "authorization_code", redirect_uri: c.redirectUri, code }).toString(),
  });
  const long = await call<{ access_token: string; expires_in: number }>(`${GRAPH}/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: c.appSecret, access_token: short.access_token })}`);
  return { token: long.access_token, expiresIn: long.expires_in, userId: String(short.user_id) };
}
/** Renova o token de longa duração (60 dias). Só funciona com token com mais de 24 h e ainda válido. */
export const refreshToken = (token: string) =>
  call<{ access_token: string; expires_in: number }>(`${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token })}`);

export interface IgProfile { user_id?: string; id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number; follows_count?: number; media_count?: number }
export const getProfile = (token: string) =>
  call<IgProfile>(`${GRAPH}/${V}/me?${new URLSearchParams({ fields: "user_id,username,name,profile_picture_url,followers_count,follows_count,media_count", access_token: token })}`, {}, 600);

export interface IgMedia { id: string; caption?: string; media_type: string; media_product_type?: string; permalink?: string; thumbnail_url?: string; media_url?: string; timestamp: string; like_count?: number; comments_count?: number }
export const getMedia = (token: string, limit = 12) =>
  call<{ data: IgMedia[] }>(`${GRAPH}/${V}/me/media?${new URLSearchParams({ fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: String(limit), access_token: token })}`, {}, 600);

export interface IgInsight { name: string; period?: string; total_value?: { value: number; breakdowns?: { dimension_keys: string[]; results: { dimension_values: string[]; value: number }[] }[] }; values?: { value: number; end_time?: string }[] }
/** Totais da conta no intervalo (since/until em segundos Unix). */
export const getAccountTotals = (token: string, userId: string, metrics: string[], since: number, until: number, breakdown?: string) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${V}/${userId}/insights?${new URLSearchParams({ metric: metrics.join(","), period: "day", metric_type: "total_value", since: String(since), until: String(until), ...(breakdown ? { breakdown } : {}), access_token: token })}`, {}, 600);
/** Série diária (só "reach" aceita série por dia). */
export const getAccountSeries = (token: string, userId: string, metric: string, since: number, until: number) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${V}/${userId}/insights?${new URLSearchParams({ metric, period: "day", since: String(since), until: String(until), access_token: token })}`, {}, 600);
export const getMediaInsights = (token: string, mediaId: string, metrics: string[]) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${V}/${mediaId}/insights?${new URLSearchParams({ metric: metrics.join(","), access_token: token })}`, {}, 900);
