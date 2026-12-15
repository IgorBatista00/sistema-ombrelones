"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { api } from "@/lib/api-client";
import { formatBRL } from "@/lib/money";
import { cn } from "@/lib/cn";

export interface CompatibleItem {
  id: string;
  slug: string;
  name: string;
  category: { name: string };
  image: { url: string; alt: string } | null;
  priceCents: number | null;
  variantId: string;
  orderable: boolean;
}

/**
 * Lista compacta de itens compatíveis (base, capa…) com botão de adicionar direto ao carrinho.
 * Quem ainda não pode comprar vê só o link para o produto.
 */
export function CompatibleList({ items, title, intro, canBuy, className }: { items: CompatibleItem[]; title: string; intro?: string; canBuy: boolean; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, true>>({});
  const [error, setError] = useState<string | null>(null);
  if (!items.length) return null;

  const add = (it: CompatibleItem) => {
    setBusy(it.id); setError(null);
    start(async () => {
      const r = await api("/api/cart", { method: "POST", body: { variantId: it.variantId, quantity: 1 } });
      setBusy(null);
      if (r.ok) { setAdded((a) => ({ ...a, [it.id]: true })); router.refresh(); }
      else setError(r.error.message);
    });
  };

  return (
    <section className={className} data-compatible>
      <h2 className="text-lg">{title}</h2>
      {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-4 py-3">
            <Link href={`/produtos/${it.slug}`} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-ink/[0.03]">
              {it.image && <Image src={it.image.url} alt={it.image.alt} fill sizes="64px" className="object-contain p-1" />}
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-wider text-muted">{it.category.name}</p>
              <Link href={`/produtos/${it.slug}`} className="line-clamp-2 text-sm hover:underline">{it.name}</Link>
              <p className="mt-0.5 text-sm font-medium">{it.priceCents != null ? formatBRL(it.priceCents) : <span className="font-normal text-muted">Preço sob consulta</span>}</p>
            </div>
            {canBuy && it.orderable && it.priceCents != null ? (
              added[it.id]
                ? <span className="shrink-0 text-sm text-success" data-compatible-added>Adicionado ✓</span>
                : <button type="button" onClick={() => add(it)} disabled={pending} className={cn("shrink-0 rounded-md border border-ink px-3 py-2 text-sm transition-colors hover:bg-ink hover:text-canvas disabled:opacity-50")} data-compatible-add>
                    {busy === it.id ? "Adicionando…" : "+ Adicionar"}
                  </button>
            ) : (
              <Link href={`/produtos/${it.slug}`} className="shrink-0 text-sm underline underline-offset-4">Ver</Link>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
