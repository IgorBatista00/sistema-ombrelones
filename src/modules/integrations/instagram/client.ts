import "server-only";
import { randomBytes } from "node:crypto";
import { AppError } from "@/lib/errors";
import { hasEncryptionKey } from "@/lib/secret-box";

/**
 * Instagram API com "Unified Login" da Meta (Facebook Login for Business com configuração) — só leitura.
 * É o único modelo disponível para apps criados a partir do fim de 2026: a pessoa entra com Instagram ou
 * Facebook, escolhe a conta profissional e o app recebe um token de "usuário do sistema" da integração.
 * PENDENTE até configurar: META_APP_ID, META_APP_SECRET, INSTAGRAM_CONFIG_ID, APP_URL e APP_ENCRYPTION_KEY.
 * Endereço de retorno a cadastrar no app: `${APP_URL}/api/admin/integracoes/instagram/callback`.
 */
const V = "v27.0";
const DIALOG = "https://www.facebook.com/dialog/oauth"; // igual à "URL de login" gerada no painel da Meta
// INSTAGRAM_API_BASE só serve para testes locais com um servidor simulado; em produção fica vazio.
const GRAPH = `${process.env.INSTAGRAM_API_BASE || "https://graph.facebook.com"}/${V}`;

export function igConfig() {
  // .trim(): um espaço ou quebra de linha colados junto com o valor no Vercel invalidam a chave
  const appId = (process.env.META_APP_ID ?? "").trim(), appSecret = (process.env.META_APP_SECRET ?? "").trim(), configId = (process.env.INSTAGRAM_CONFIG_ID ?? "").trim();
  const base = (process.env.APP_URL ?? "").trim().replace(/\/$/, "");
  const missing = [!appId && "META_APP_ID", !appSecret && "META_APP_SECRET", !configId && "INSTAGRAM_CONFIG_ID", !base && "APP_URL", !hasEncryptionKey() && "APP_ENCRYPTION_KEY"].filter(Boolean) as string[];
  return { appId, appSecret, configId, redirectUri: `${base}/api/admin/integracoes/instagram/callback`, missing, configured: missing.length === 0 };
}

export const newState = () => randomBytes(24).toString("base64url");
/** As permissões vêm da configuração (config_id) cadastrada no app da Meta — não vão na URL. */
export function authorizationUrl(state: string) {
  const c = igConfig();
  const u = new URL(DIALOG);
  // override_default_response_type: necessário para a configuração que devolve token de usuário do sistema
  u.search = new URLSearchParams({ client_id: c.appId, config_id: c.configId, override_default_response_type: "true", redirect_uri: c.redirectUri, response_type: "code", state }).toString();
  return u.toString();
}

interface MetaError { error?: { message?: string; code?: number; error_subcode?: number; type?: string } }
async function call<T>(url: string, revalidate = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/json" }, ...(revalidate ? { next: { revalidate } } : { cache: "no-store" }) });
  } catch {
    throw new AppError("IG_UNAVAILABLE", "Não foi possível falar com o Instagram agora. Tente novamente em instantes.", 502);
  }
  if (res.ok) return res.json() as Promise<T>;
  const body = (await res.json().catch(() => ({}))) as MetaError;
  const code = body.error?.code;
  if (code != null && code !== 100) console.error("instagram.api", new URL(url).pathname.replace(/\/\d{6,}/g, "/{id}"), `#${code}`, body.error?.message?.slice(0, 220));
  if (code === 190 || res.status === 401) throw new AppError("IG_UNAUTHORIZED", "A autorização do Instagram expirou ou foi revogada. Conecte a conta novamente.", 401);
  if (code === 4 || code === 17 || code === 32 || code === 613 || res.status === 429) throw new AppError("IG_RATE_LIMIT", "Limite de consultas do Instagram atingido. Aguarde alguns minutos.", 429);
  if (code === 10 || code === 200) throw new AppError("IG_PERMISSION", "O Instagram não liberou estas estatísticas. Confira se a conta é Profissional e se a permissão de estatísticas (instagram_manage_insights) está na configuração do login.", 403);
  // detalhe técnico da Meta (sem tokens) para diagnóstico: etapa + código + mensagem
  const step = new URL(url).pathname.replace(/^\/v[\d.]+/, "").replace(/\/\d{6,}/g, "/{id}");
  const det = [step, body.error?.code != null ? `#${body.error.code}${body.error.error_subcode ? `/${body.error.error_subcode}` : ""}` : `HTTP ${res.status}`, body.error?.message?.slice(0, 220)].filter(Boolean).join(" · ");
  console.error("instagram.api", det);
  throw new AppError("IG_ERROR", `Instagram respondeu com erro (${det}).`, 502);
}
const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

/** Troca o código pelo token de usuário do sistema da integração (pode não ter validade). */
export async function exchangeCode(code: string) {
  const c = igConfig();
  const r = await call<{ access_token: string; expires_in?: number }>(`${GRAPH}/oauth/access_token?${q({ client_id: c.appId, client_secret: c.appSecret, redirect_uri: c.redirectUri, code })}`);
  return { token: r.access_token, expiresIn: r.expires_in && r.expires_in > 0 ? r.expires_in : null };
}

/** Contas do Instagram compartilhadas com o app na hora do login. */
export const getAssignedAccounts = (token: string) =>
  call<{ data: { id: string; username?: string }[] }>(`${GRAPH}/me/assigned_instagram_accounts?${q({ access_token: token })}`);

export interface IgProfile { id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number; follows_count?: number; media_count?: number }
export const getProfile = (token: string, igId: string) =>
  call<IgProfile>(`${GRAPH}/${igId}?${q({ fields: "id,username,name,profile_picture_url,followers_count,follows_count,media_count", access_token: token })}`, 600);

export interface IgMedia { id: string; caption?: string; media_type: string; media_product_type?: string; permalink?: string; thumbnail_url?: string; media_url?: string; timestamp: string; like_count?: number; comments_count?: number }
export const getMedia = (token: string, igId: string, limit = 12) =>
  call<{ data: IgMedia[] }>(`${GRAPH}/${igId}/media?${q({ fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: String(limit), access_token: token })}`, 600);

export interface IgInsight { name: string; period?: string; total_value?: { value: number; breakdowns?: { dimension_keys: string[]; results: { dimension_values: string[]; value: number }[] }[] }; values?: { value: number; end_time?: string }[] }
/** Totais da conta no intervalo (since/until em segundos Unix). */
export const getAccountTotals = (token: string, igId: string, metrics: string[], since: number, until: number, breakdown?: string) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${igId}/insights?${q({ metric: metrics.join(","), period: "day", metric_type: "total_value", since: String(since), until: String(until), ...(breakdown ? { breakdown } : {}), access_token: token })}`, 600);
/** Série diária (só "reach" aceita série por dia). */
export const getAccountSeries = (token: string, igId: string, metric: string, since: number, until: number) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${igId}/insights?${q({ metric, period: "day", since: String(since), until: String(until), access_token: token })}`, 600);
export const getMediaInsights = (token: string, mediaId: string, metrics: string[]) =>
  call<{ data: IgInsight[] }>(`${GRAPH}/${mediaId}/insights?${q({ metric: metrics.join(","), access_token: token })}`, 900);

export const IG_PERMISSIONS = ["instagram_basic", "instagram_manage_insights"];
