"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ProductDetail } from "@/modules/catalog/queries";
import { formatBRL } from "@/lib/money";
import { Button, ButtonLink } from "@/components/ui/button";
import { Price } from "@/components/catalog/price";
import { VOLUME_MIN_QTY, effectiveUnitPrice, volumeOffPct } from "@/modules/pricing/volume";
import { api } from "@/lib/api-client";

type Variant = ProductDetail["variants"][number];

export function BuyBox({ variants, locked, loggedIn, canBuy }: { variants: Variant[]; locked: boolean; loggedIn: boolean; canBuy: boolean }) {
  const [vid, setVid] = useState(variants[0]?.id);
  const v = variants.find((x) => x.id === vid) ?? variants[0];
  const [qty, setQty] = useState(v?.saleUnit ?? 1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  // aviso do desconto por quantidade depois de adicionar menos que o mínimo
  const [offer, setOffer] = useState<{ inCart: number; target: number; base: number; vol: number } | null>(null);
  const offerBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offer) return;
    offerBox.current?.querySelector<HTMLButtonElement>("[data-offer-take]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOffer(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [offer]);
  const router = useRouter();
  if (!v) return <p className="mt-6 text-sm text-muted">Produto indisponível no momento.</p>;

  const maxQty = v.availability.state === "in_stock" ? v.availability.available : 100_000;
  const sellable = v.availability.state === "in_stock" || v.availability.state === "made_to_order";
  const step = v.saleUnit;

  const selectVariant = (id: string) => {
    setVid(id);
    const nv = variants.find((x) => x.id === id)!;
    setQty(nv.saleUnit);
    window.dispatchEvent(new CustomEvent("variant-change", { detail: id }));
  };

  const add = () => start(async () => {
    setMsg(null);
    const r = await api<{ lines: { variantId: string; quantity: number; volumeApplied: boolean; volumePriceCents: number | null; basePriceCents: number | null }[] }>("/api/cart", { method: "POST", body: { variantId: v.id, quantity: qty } });
    if (!r.ok) { setMsg({ ok: false, text: r.error.message }); return; }
    const line = r.data.lines.find((l) => l.variantId === v.id);
    setMsg({ ok: true, text: line?.volumeApplied ? "Adicionado com desconto por quantidade." : "Adicionado ao carrinho." });
    router.refresh();
    if (line && !line.volumeApplied && line.volumePriceCents != null && line.basePriceCents != null) {
      const target = Math.ceil(VOLUME_MIN_QTY / step) * step; // respeita a venda em múltiplos
      if (target <= maxQty) setOffer({ inCart: line.quantity, target, base: line.basePriceCents, vol: line.volumePriceCents });
    }
  });

  const takeOffer = () => start(async () => {
    if (!offer) return;
    const r = await api("/api/cart", { method: "PATCH", body: { variantId: v.id, quantity: offer.target } });
    setOffer(null);
    if (r.ok) { setMsg({ ok: true, text: `Pronto: ${offer.target} unidades com desconto por quantidade.` }); router.refresh(); }
    else setMsg({ ok: false, text: r.error.message });
  });

  return (
    <div className="mt-6">
      <p className="text-xs text-muted">SKU {v.sku}{v.sizeLabel && <> · {v.sizeLabel}</>}</p>
      <div className="mt-6"><Price cents={v.priceCents} locked={locked} size="lg" /></div>
      {v.priceCents != null && v.volumePriceCents != null && (
        <p className="mt-2 inline-flex flex-wrap items-baseline gap-x-2 rounded bg-brand-soft px-3 py-1.5 text-sm text-ink" data-volume-offer>
          <span>A partir de <b>{VOLUME_MIN_QTY} unidades</b>:</span>
          <span><b>{formatBRL(v.volumePriceCents)}</b> cada</span>
          <span className="text-xs text-muted">({volumeOffPct(v.priceCents, v.volumePriceCents)}% de desconto)</span>
        </p>
      )}

      {variants.length > 1 && (
        <fieldset className="mt-8">
          <legend className="label mb-3">Cor / acabamento</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <button key={x.id} type="button" onClick={() => selectVariant(x.id)} aria-pressed={x.id === v.id}
                className={`rounded border px-4 py-2 text-sm transition-colors ${x.id === v.id ? "border-ink bg-ink text-canvas" : "border-line hover:border-ink"}`}>
                {[x.color, x.finish, x.sizeLabel].filter(Boolean).join(" · ") || x.name || x.sku}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <p className={`mt-6 text-sm ${v.availability.state === "in_stock" ? "text-success" : "text-muted"}`}>{v.stockLabel}</p>

      {canBuy ? (
        <div className="mt-6 space-y-4">
          <div className="flex items-stretch gap-3">
            <div className="flex h-12 items-center rounded border border-line" role="group" aria-label="Quantidade">
              <button className="h-full w-11 text-lg disabled:opacity-30" onClick={() => setQty((q) => Math.max(step, q - step))} disabled={qty <= step} aria-label="Diminuir">−</button>
              <input type="number" inputMode="numeric" min={step} step={step} max={maxQty} value={qty}
                onChange={(e) => setQty(Math.max(step, Math.min(maxQty, Number(e.target.value) || step)))}
                className="h-full w-14 bg-transparent text-center text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" aria-label="Quantidade" />
              <button className="h-full w-11 text-lg disabled:opacity-30" onClick={() => setQty((q) => Math.min(maxQty, q + step))} disabled={qty + step > maxQty} aria-label="Aumentar">+</button>
            </div>
            <Button variant="brand" className="flex-1" onClick={add} disabled={!sellable || pending || v.priceCents == null}>{pending ? "Adicionando…" : "Adicionar ao carrinho"}</Button>
          </div>
          {v.priceCents != null && <p className="text-sm text-muted">Subtotal: <span className="text-ink">{formatBRL((effectiveUnitPrice(v.priceCents, v.volumePriceCents, qty).unitCents ?? v.priceCents) * qty)}</span>{effectiveUnitPrice(v.priceCents, v.volumePriceCents, qty).volume && <span className="ml-1 text-xs text-success">com desconto por quantidade</span>}{step > 1 && <> · vendido em múltiplos de {step}</>}</p>}
          {msg && <p role="status" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text} {msg.ok && <Link href="/carrinho" className="link text-ink">Ver carrinho</Link>}</p>}
        </div>
      ) : !loggedIn ? (
        <div className="mt-8" data-buy-signup>
          <p className="mb-3 text-sm text-muted">Para comprar pelo site, faça seu cadastro. É rápido e sem pedido mínimo.</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/cadastro" variant="brand" className="flex-1">Fazer cadastro</ButtonLink>
            <ButtonLink href="/entrar" variant="secondary" className="flex-1">Já tenho cadastro</ButtonLink>
          </div>
        </div>
      ) : (
        <p className="mt-8 text-sm text-muted">As compras pelo site são liberadas assim que o seu cadastro for confirmado.</p>
      )}

      {offer && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 p-4 sm:items-center" onClick={() => setOffer(null)} data-volume-popup>
          <div ref={offerBox} role="dialog" aria-modal="true" aria-labelledby="vol-title" className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="label">Desconto por quantidade</p>
            <h2 id="vol-title" className="mt-2 text-xl font-medium">Leve {offer.target} e pague {formatBRL(offer.vol)} cada</h2>
            <p className="mt-2 text-sm text-muted">
              Você tem {offer.inCart} {offer.inCart === 1 ? "unidade" : "unidades"} no carrinho a {formatBRL(offer.base)} cada. A partir de {offer.target} unidades o preço cai para <b className="text-ink">{formatBRL(offer.vol)}</b> por unidade ({volumeOffPct(offer.base, offer.vol)}% de desconto).
            </p>
            <p className="mt-3 rounded bg-brand-soft px-3 py-2 text-sm">
              {offer.target} un. × {formatBRL(offer.vol)} = <b>{formatBRL(offer.target * offer.vol)}</b>
              <span className="ml-1 text-xs text-muted">(sem o desconto seriam {formatBRL(offer.target * offer.base)})</span>
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <Button data-offer-take variant="brand" className="w-full sm:flex-1" onClick={takeOffer} disabled={pending}>Quero {offer.target} unidades</Button>
              <Button variant="secondary" className="w-full sm:flex-1" onClick={() => setOffer(null)}>Continuar com {offer.inCart}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
