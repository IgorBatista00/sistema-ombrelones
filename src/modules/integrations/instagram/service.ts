import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { open, seal } from "@/lib/secret-box";
import { delta, mkRange, type MkPeriod } from "@/modules/marketing/rules";
import { exchangeCode, getAccountSeries, getAccountTotals, getMedia, getMediaInsights, getProfile, igConfig, refreshToken } from "./client";
import { chunks, needsRefresh, seriesByDay, sumBreakdown, sumTotals } from "./rules";

const KEY = "instagram";
interface Stored { userId: string; username: string; token: string; expiresAt: string; issuedAt: string; connectedAt: string; connectedBy: string }

async function load(): Promise<Stored | null> {
  const s = await db.setting.findUnique({ where: { key: KEY } });
  const v = s?.value as Partial<Stored> | null;
  return v?.token && v.userId ? (v as Stored) : null;
}
async function store(v: Stored, by: string) {
  await db.setting.upsert({ where: { key: KEY }, update: { value: v as object, updatedBy: by }, create: { key: KEY, value: v as object, updatedBy: by } });
}

export async function igStatus() {
  const c = igConfig();
  const s = await load();
  const expired = s ? new Date(s.expiresAt).getTime() < Date.now() : false;
  return { configured: c.configured, missing: c.missing, redirectUri: c.redirectUri, connected: !!s && !expired, expired, username: s?.username ?? null, connectedAt: s?.connectedAt ?? null, expiresAt: s?.expiresAt ?? null };
}

export async function completeIgConnection(actorId: string, code: string) {
  const t = await exchangeCode(code);
  const p = await getProfile(t.token);
  const now = new Date();
  await store({ userId: p.user_id ?? p.id ?? t.userId, username: p.username, token: seal(t.token), expiresAt: new Date(now.getTime() + t.expiresIn * 1000).toISOString(), issuedAt: now.toISOString(), connectedAt: now.toISOString(), connectedBy: actorId }, actorId);
  await db.auditLog.create({ data: { actorId, action: "instagram.connect", entity: "Setting", entityId: KEY, after: { username: p.username } } });
}

export async function disconnectIg(actorId: string) {
  await db.setting.deleteMany({ where: { key: KEY } });
  await db.auditLog.create({ data: { actorId, action: "instagram.disconnect", entity: "Setting", entityId: KEY } });
}

/** Token válido (renova sozinho quando faltam menos de 10 dias para vencer). */
async function token(): Promise<{ token: string; userId: string } | null> {
  const s = await load();
  if (!s) return null;
  let t = open(s.token);
  const exp = new Date(s.expiresAt), iss = new Date(s.issuedAt);
  if (exp.getTime() < Date.now()) return null;
  if (needsRefresh(exp, iss)) {
    try {
      const r = await refreshToken(t);
      t = r.access_token;
      const now = new Date();
      await store({ ...s, token: seal(t), expiresAt: new Date(now.getTime() + r.expires_in * 1000).toISOString(), issuedAt: now.toISOString() }, s.connectedBy);
    } catch { /* segue com o token atual enquanto ele valer */ }
  }
  return { token: t, userId: s.userId };
}

const TOTALS = ["views", "reach", "accounts_engaged", "total_interactions", "likes", "comments", "shares", "saves"];

async function totals(tk: string, uid: string, from: Date, to: Date) {
  const parts = chunks(from, to);
  const [main, follows, links] = await Promise.all([
    Promise.all(parts.map(([a, b]) => getAccountTotals(tk, uid, TOTALS, a, b))),
    Promise.all(parts.map(([a, b]) => getAccountTotals(tk, uid, ["follows_and_unfollows"], a, b, "follow_type"))).catch(() => []),
    Promise.all(parts.map(([a, b]) => getAccountTotals(tk, uid, ["profile_links_taps"], a, b, "contact_button_type"))).catch(() => []),
  ]);
  const f = sumBreakdown(follows, "follows_and_unfollows");
  const nums: Record<string, number> = { ...sumTotals(main), follows: f.FOLLOWER ?? 0, unfollows: f.NON_FOLLOWER ?? 0 };
  return { nums, links: sumBreakdown(links, "profile_links_taps") };
}

export async function instagramDashboard(period: MkPeriod, now = new Date()) {
  const tk = await token();
  if (!tk) throw new AppError("IG_NOT_CONNECTED", "Instagram não conectado.", 400);
  const { from, to, prevFrom, prevTo } = mkRange(period, now);
  const until = new Date(Math.min(to.getTime(), now.getTime()));
  const [profile, cur, prev, series, media, siteVisits, sitePrev] = await Promise.all([
    getProfile(tk.token),
    totals(tk.token, tk.userId, from, until),
    totals(tk.token, tk.userId, prevFrom, new Date(Math.min(prevTo.getTime(), prevFrom.getTime() + (until.getTime() - from.getTime())))).catch(() => null),
    period === "hoje" ? Promise.resolve([]) : Promise.all(chunks(from, until).map(([a, b]) => getAccountSeries(tk.token, tk.userId, "reach", a, b))).catch(() => []),
    getMedia(tk.token, 12).catch(() => ({ data: [] })),
    db.pageView.count({ where: { entry: true, source: "instagram", createdAt: { gte: from, lt: to } } }),
    db.pageView.count({ where: { entry: true, source: "instagram", createdAt: { gte: prevFrom, lt: prevTo } } }),
  ]);
  const posts = await Promise.all(media.data.map(async (m) => {
    const metrics = m.media_product_type === "STORY" ? ["reach", "views"] : ["reach", "views", "saved", "shares", "total_interactions"];
    const ins = await getMediaInsights(tk.token, m.id, metrics).catch(() => null);
    const v = ins ? sumTotals([{ data: ins.data.map((d) => ({ ...d, total_value: { value: d.values?.[0]?.value ?? d.total_value?.value ?? 0 } })) }]) : {};
    return { id: m.id, caption: m.caption?.slice(0, 120) ?? "", type: m.media_product_type === "REELS" ? "REELS" : m.media_type, permalink: m.permalink ?? null, thumb: m.thumbnail_url ?? (m.media_type !== "VIDEO" ? m.media_url ?? null : null), at: m.timestamp, likes: m.like_count ?? null, comments: m.comments_count ?? null, reach: v.reach ?? null, views: v.views ?? null, saved: v.saved ?? null, shares: v.shares ?? null };
  }));
  const k = (name: string) => ({ value: cur.nums[name] ?? 0, delta: prev ? delta(cur.nums[name] ?? 0, prev.nums[name] ?? 0) : null });
  return {
    period, from, to: until,
    profile: { username: profile.username, name: profile.name ?? null, picture: profile.profile_picture_url ?? null, followers: profile.followers_count ?? null, following: profile.follows_count ?? null, posts: profile.media_count ?? null },
    kpis: { views: k("views"), reach: k("reach"), engaged: k("accounts_engaged"), interactions: k("total_interactions"), follows: k("follows"), unfollows: k("unfollows"), siteVisits: { value: siteVisits, delta: delta(siteVisits, sitePrev) } },
    interactions: { likes: cur.nums.likes ?? 0, comments: cur.nums.comments ?? 0, shares: cur.nums.shares ?? 0, saves: cur.nums.saves ?? 0 },
    links: Object.entries(cur.links).map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value),
    reachByDay: seriesByDay(series),
    posts,
  };
}
