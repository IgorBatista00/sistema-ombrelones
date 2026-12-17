"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ProductDetail } from "@/modules/catalog/queries";
import { formatBRL } from "@/lib/money";
import { Button, ButtonLink } from "@/components/ui/button";
import { Price } from "@/components/catalog/price";
import { VOLUME_MIN_QTY, effectiveUnitPrice, unitsToVolume, volumeOffPct } from "@/modules/pricing/volume";
import { api } from "@/lib/api-client";
import { PaymentInfo } from "./payment-info";
import type { PaymentDisplayConfig } from "@/modules/pricing/payment-display";

type Variant = ProductDetail["variants"][number];

type Props = {
  variants: Variant[]; locked: boolean; loggedIn: boolean; canBuy: boolean;
  /** caminho da página do produto (para voltar depois de entrar) */
  path: string;
  /** usuário logado sem empresa (entrou com o Google e ainda não informou o CNPJ) */
  needsCompany?: boolean;
  payment?: PaymentDisplayConfig | null;
  onlinePayment?: boolean;
};

export function BuyBox({ variants, locked, loggedIn, canBuy, path, needsCompany = false, payment = null, onlinePayment = false }: Props) {
  const [vid, setVid] = useState(variants[0]?.id);
  const v = variants.find((x) => x.id === vid) ?? variants[0];
  const [qty, setQty] = useState(v?.saleUnit ?? 1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  // aviso do desconto por quantidade depois de adicionar menos que o mínimo
  const [offer, setOffer] = useState<{ inCart: number; cartUnits: number; missing: number; target: number; base: number; vol: number } | null>(null);
  const offerBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offer) return;
    offerBox.current?.querySelector<HTMLButtonElement>("[data-offer-take]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOffer(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [offer]);
  const router = useRouter();

  // Volta do login/cadastro: "?comprar=<variação>~<qtd>~<carrinho|ficar>" coloca o item no carrinho sozinho
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !canBuy) return;
    const p = new URLSearchParams(window.location.search).get("comprar");
    if (!p) return;
    resumed.current = true;
    const [rid, rq, go] = p.split("~");
    const target = variants.find((x) => x.id === rid);
    // tira o pedido do endereço ANTES de adicionar (recarregar a página não soma o item de novo)
    const url = new URL(window.location.href); url.searchParams.delete("comprar");
    const clean = `${url.pathname}${url.search}${url.hash}`;
    router.replace(clean, { scroll: false }); window.history.replaceState(window.history.state, "", clean);
    if (!target) return;
    if (target.id !== vid) { setVid(target.id); window.dispatchEvent(new CustomEvent("variant-change", { detail: target.id })); }
    const q = Math.max(target.saleUnit, Number(rq) || target.saleUnit);
    setQty(q);
    start(async () => {
      const r = await api("/api/cart", { method: "POST", body: { variantId: target.id, quantity: q } });
      if (!r.ok) { setMsg({ ok: false, text: r.error.message }); return; }
      if (go === "carrinho") { router.push("/carrinho"); router.refresh(); return; }
      setMsg({ ok: true, text: "Pronto: o item que você escolheu já está no carrinho." }); router.refresh();
      window.dispatchEvent(new Event("cart-changed"));
    });
  }, [canBuy]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Sem conta: leva para entrar/criar conta e volta para cá com o item escolhido. */
  const loginUrl = (go: "carrinho" | "ficar", to: "entrar" | "cadastro" = "entrar") => {
    const back = `${path}?comprar=${encodeURIComponent(`${vid}~${qty}~${go}`)}`;
    return `/${to}?next=${encodeURIComponent(back)}&motivo=compra`;
  };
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
    const r = await api<{ cartUnits?: number; lines: { variantId: string; quantity: number; volumeApplied: boolean; volumePriceCents: number | null; basePriceCents: number | null }[] }>("/api/cart", { method: "POST", body: { variantId: v.id, quantity: qty } });
    if (!r.ok) { setMsg({ ok: false, text: r.error.message }); return; }
    const line = r.data.lines.find((l) => l.variantId === v.id);
    setMsg({ ok: true, text: line?.volumeApplied ? "Adicionado com desconto por quantidade." : "Adicionado ao carrinho." });
    router.refresh();
    // desconto vale para o carrinho todo (3+ itens, qualquer produto): mostra quantos faltam
    const units = r.data.cartUnits ?? r.data.lines.reduce((a, l) => a + l.quantity, 0);
    const missing = unitsToVolume(units);
    if (line && !line.volumeApplied && missing > 0 && line.volumePriceCents != null && line.basePriceCents != null) {
      const target = line.quantity + Math.ceil(missing / step) * step; // respeita a venda em múltiplos
      if (target <= maxQty) setOffer({ inCart: line.quantity, cartUnits: units, missing, target, base: line.basePriceCents, vol: line.volumePriceCents });
    }
  });

  const buyNow = () => start(async () => {
    setMsg(null);
    const r = await api("/api/cart", { method: "POST", body: { variantId: v.id, quantity: qty } });
    if (!r.ok) { setMsg({ ok: false, text: r.error.message }); return; }
    router.push("/carrinho"); router.refresh();
  });

  const takeOffer = () => start(async () => {
    if (!offer) return;
    const r = await api("/api/cart", { method: "PATCH", body: { variantId: v.id, quantity: offer.target } });
    setOffer(null);
    if (r.ok) { setMsg({ ok: true, text: `Pronto: ${offer.target} unidades deste item. O desconto por quantidade já vale para o carrinho.` }); router.refresh(); }
    else setMsg({ ok: false, text: r.error.message });
  });

  return (
    <div className="mt-6">
      <p className="text-xs text-muted">SKU {v.sku}{v.sizeLabel && <> · {v.sizeLabel}</>}</p>
      <div className="mt-6"><Price cents={v.priceCents} locked={locked} size="lg" /></div>
      {v.priceCents != null && !locked && <PaymentInfo priceCents={v.priceCents} cfg={payment} onlinePayment={onlinePayment} />}
      {v.priceCents != null && v.volumePriceCents != null && (
        <p className="mt-2 inline-flex flex-wrap items-baseline gap-x-2 rounded bg-brand-soft px-3 py-1.5 text-sm text-ink" data-volume-offer>
          <span>Com <b>{VOLUME_MIN_QTY} ou mais itens</b> no carrinho (podem ser produtos diferentes):</span>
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

      {canBuy || !loggedIn ? (
        <div className="mt-6 space-y-3" data-buy-actions>
          <div className="flex items-stretch gap-3">
            <div className="flex h-12 items-center rounded border border-line" role="group" aria-label="Quantidade">
              <button className="h-full w-11 text-lg disabled:opacity-30" onClick={() => setQty((q) => Math.max(step, q - step))} disabled={qty <= step} aria-label="Diminuir">−</button>
              <input type="number" inputMode="numeric" min={step} step={step} max={maxQty} value={qty}
                onChange={(e) => setQty(Math.max(step, Math.min(maxQty, Number(e.target.value) || step)))}
                className="h-full w-14 bg-transparent text-center text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" aria-label="Quantidade" />
              <button className="h-full w-11 text-lg disabled:opacity-30" onClick={() => setQty((q) => Math.min(maxQty, q + step))} disabled={qty + step > maxQty} aria-label="Aumentar">+</button>
            </div>
            {canBuy
              ? <Button variant="brand" className="flex-1" onClick={buyNow} disabled={!sellable || pending || v.priceCents == null} data-buy-now>{pending ? "Aguarde…" : "Comprar agora"}</Button>
              : <ButtonLink href={loginUrl("carrinho")} variant="brand" className={`flex-1 ${!sellable || v.priceCents == null ? "pointer-events-none opacity-50" : ""}`} data-buy-now>Comprar agora</ButtonLink>}
          </div>
          {canBuy
            ? <Button variant="secondary" className="w-full" onClick={add} disabled={!sellable || pending || v.priceCents == null} data-buy-add>{pending ? "Adicionando…" : "Adicionar ao carrinho"}</Button>
            : <ButtonLink href={loginUrl("ficar")} variant="secondary" className={`w-full ${!sellable || v.priceCents == null ? "pointer-events-none opacity-50" : ""}`} data-buy-add>Adicionar ao carrinho</ButtonLink>}
          {!loggedIn && <p className="text-xs text-muted" data-buy-login-hint>Para comprar, entre na sua conta ou crie o cadastro da empresa (leva 1 minuto). Depois voltamos para cá com o item no carrinho.</p>}
          {v.priceCents != null && <p className="text-sm text-muted">Subtotal: <span className="text-ink">{formatBRL((effectiveUnitPrice(v.priceCents, v.volumePriceCents, qty).unitCents ?? v.priceCents) * qty)}</span>{effectiveUnitPrice(v.priceCents, v.volumePriceCents, qty).volume && <span className="ml-1 text-xs text-success">com desconto por quantidade</span>}{step > 1 && <> · vendido em múltiplos de {step}</>}</p>}
          {msg && <p role="status" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text} {msg.ok && <Link href="/carrinho" className="link text-ink">Ver carrinho</Link>}</p>}
        </div>
      ) : needsCompany ? (
        <div className="mt-8 rounded-md border border-line bg-tint/60 p-4 text-sm" data-buy-needs-company>
          <p className="font-medium">Falta só o CNPJ da sua empresa</p>
          <p className="mt-1 text-muted">Informe o CNPJ para liberar as compras pela sua conta.</p>
          <ButtonLink href={`/cadastro/empresa?next=${encodeURIComponent(path)}`} variant="brand" className="mt-3 w-full">Completar cadastro</ButtonLink>
        </div>
      ) : (
        <p className="mt-8 text-sm text-muted">As compras pelo site são liberadas assim que o seu cadastro for confirmado.</p>
      )}

      {offer && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 p-4 sm:items-center" onClick={() => setOffer(null)} data-volume-popup>
          <div ref={offerBox} role="dialog" aria-modal="true" aria-labelledby="vol-title" className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="label">Desconto por quantidade</p>
            <h2 id="vol-title" className="mt-2 text-xl font-medium">Faltam {offer.missing} {offer.missing === 1 ? "item" : "itens"} para o desconto</h2>
            <p className="mt-2 text-sm text-muted">
              Com <b className="text-ink">{VOLUME_MIN_QTY} ou mais itens no carrinho</b> (podem ser produtos diferentes: ombrelone, base, capa…), cada item sai pelo preço com desconto. Você tem {offer.cartUnits} {offer.cartUnits === 1 ? "item" : "itens"} no carrinho.
            </p>
            <p className="mt-3 rounded bg-brand-soft px-3 py-2 text-sm">
              Este produto: <s className="text-muted">{formatBRL(offer.base)}</s> → <b>{formatBRL(offer.vol)}</b> cada ({volumeOffPct(offer.base, offer.vol)}% de desconto)
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <Button data-offer-take variant="brand" className="w-full sm:flex-1" onClick={takeOffer} disabled={pending}>Levar {offer.target} deste</Button>
              <Button variant="secondary" className="w-full sm:flex-1" onClick={() => { setOffer(null); router.push("/produtos"); }}>Escolher outros produtos</Button>
            </div>
            <button type="button" className="mt-3 w-full text-center text-xs text-muted hover:text-ink" onClick={() => setOffer(null)}>Agora não</button>
          </div>
        </div>
      )}
    </div>
  );
}
