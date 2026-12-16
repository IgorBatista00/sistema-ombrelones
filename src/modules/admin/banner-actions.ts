"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/session";
import { deleteBanner, reorderBanners, saveBanner } from "@/modules/marketing/banners";

type R<T> = { ok: true; data: T } | { ok: false; error: string };
async function run<T>(action: string, fn: () => Promise<T>, entityId?: string): Promise<R<T>> {
  try {
    const { user } = await requireAdmin("PRODUCTS");
    const data = await fn();
    await db.auditLog.create({ data: { actorId: user.id, action, entity: "HomeBanner", entityId: entityId ?? (data as { id?: string })?.id ?? null } });
    revalidatePath("/"); revalidatePath("/admin/banners");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

export const saveBannerAction = async (id: string | null, input: unknown) => run(id ? "banner.update" : "banner.create", () => saveBanner(id, input), id ?? undefined);
export const deleteBannerAction = async (id: string) => run("banner.delete", () => deleteBanner(id), id);
export const reorderBannersAction = async (ids: string[]) => run("banner.reorder", () => reorderBanners(ids));
