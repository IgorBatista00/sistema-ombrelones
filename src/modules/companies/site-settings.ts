import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Dados institucionais exibidos no site, editáveis no painel (Setting "company"/"contact").
 * Sem cadastro, os campos aparecem como PENDENTES — nunca inventados.
 */
export interface SiteSettings {
  brandName: string;
  legalName: string | null;
  cnpj: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  about: string | null;
  businessHours: string | null;
  /** perfil do Instagram (URL completa) */
  instagram: string | null;
  /** destaque comercial (barra do topo e item do menu); null = desligado */
  promo: { barText: string; barLink: string; navLabel: string; navLink: string } | null;
}

/** "@ombrelar", "ombrelar" ou URL → URL do perfil. */
export function instagramUrl(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return t.replace(/^http:/i, "https:");
  const user = t.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "");
  return /^[a-z0-9._]{1,30}$/i.test(user) ? `https://www.instagram.com/${user}/` : null;
}

/** Destaque padrão: o desconto por quantidade, que é real (3+ itens no carrinho, de qualquer produto = preço de volume). */
const DEFAULT_PROMO = { barText: "Desconto automático a partir de 3 itens no carrinho", barLink: "/produtos", navLabel: "Desconto por quantidade", navLink: "/produtos" };

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const rows = await db.setting.findMany({ where: { key: { in: ["company", "contact", "brand", "promo"] } } }).catch(() => []);
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value as Record<string, string>]));
  return {
    brandName: v.brand?.name ?? "Ombrelar",
    legalName: v.company?.legalName ?? null,
    cnpj: v.company?.cnpj ?? null,
    address: v.company?.address ?? null,
    email: v.contact?.email ?? null,
    phone: v.contact?.phone ?? null,
    whatsapp: v.contact?.whatsapp ?? process.env.NEXT_PUBLIC_WHATSAPP ?? null,
    about: v.company?.about ?? null,
    businessHours: v.contact?.businessHours ?? null,
    instagram: instagramUrl(v.contact?.instagram),
    promo: v.promo?.active === "off" ? null : {
      // texto antigo da regra ("do mesmo item") é trocado pelo da regra atual
      barText: (v.promo?.barText && !/mesmo item/i.test(v.promo.barText) ? v.promo.barText : "") || DEFAULT_PROMO.barText, barLink: v.promo?.barLink || DEFAULT_PROMO.barLink,
      navLabel: v.promo?.navLabel || DEFAULT_PROMO.navLabel, navLink: v.promo?.navLink || DEFAULT_PROMO.navLink,
    },
  };
});
