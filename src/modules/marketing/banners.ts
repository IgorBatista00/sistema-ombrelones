import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

export type BannerRow = { id: string; imageUrl: string; mobileImageUrl: string | null; alt: string; href: string | null; isActive: boolean; position: number };

const url = z.string().trim().max(500).refine((v) => v.startsWith("/") || /^https:\/\//.test(v), "Imagem inválida.");
const bannerSchema = z.object({
  imageUrl: url,
  mobileImageUrl: url.nullable().optional().or(z.literal("").transform(() => null)),
  alt: z.string().trim().min(3, "Descreva o banner (ex.: “Ombrelones laterais Elos 3,50 m”).").max(160),
  href: z.string().trim().max(300).optional().nullable().transform((v) => v || null)
    .refine((v) => v == null || v.startsWith("/") || /^https:\/\//.test(v), "O link deve começar com / (página do site) ou https://."),
  isActive: z.boolean().optional().default(true),
});

/** Banners ativos, na ordem do carrossel. */
export async function activeBanners(): Promise<BannerRow[]> {
  return db.homeBanner.findMany({ where: { isActive: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }).catch(() => []);
}
export async function allBanners(): Promise<BannerRow[]> {
  return db.homeBanner.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
}

export async function saveBanner(id: string | null, input: unknown) {
  const p = bannerSchema.safeParse(input);
  if (!p.success) throw new AppError("VALIDATION", p.error.issues[0]?.message ?? "Dados inválidos.", 422);
  const d = { ...p.data, mobileImageUrl: p.data.mobileImageUrl ?? null };
  if (id) return db.homeBanner.update({ where: { id }, data: d });
  const last = await db.homeBanner.aggregate({ _max: { position: true } });
  if ((await db.homeBanner.count()) >= 12) throw new AppError("VALIDATION", "Limite de 12 banners. Remova um antes de adicionar outro.", 422);
  return db.homeBanner.create({ data: { ...d, position: (last._max.position ?? -1) + 1 } });
}

export async function deleteBanner(id: string) { await db.homeBanner.delete({ where: { id } }); }

/** Grava a nova ordem (lista de ids). */
export async function reorderBanners(ids: string[]) {
  await db.$transaction(ids.map((id, position) => db.homeBanner.update({ where: { id }, data: { position } })));
}
