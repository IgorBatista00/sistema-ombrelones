"use client";
import { useState } from "react";
import { formatBRL } from "@/lib/money";
import { paymentDisplay, type PaymentDisplayConfig } from "@/modules/pricing/payment-display";

const Pix = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden><path d="M12 3l9 9-9 9-9-9 9-9z" /><path d="M8.5 12h7M12 8.5v7" /></svg>;
const Card = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></svg>;
const Bill = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><path d="M5 5v14M8 5v14M11 5v14M15 5v14M17 5v14M20 5v14" /></svg>;

/**
 * Condições de pagamento logo abaixo do preço (como nas grandes lojas): preço no Pix, parcelamento e boleto,
 * mais "Ver formas de pagamento". Só mostra o que está ligado em Configurações › Condições comerciais.
 */
export function PaymentInfo({ priceCents, cfg, onlinePayment }: { priceCents: number; cfg: PaymentDisplayConfig | null; onlinePayment: boolean }) {
  const [open, setOpen] = useState(false);
  const d = paymentDisplay(priceCents, cfg);
  if (!d.pix && !d.card && !d.boleto) return null;
  return (
    <div className="mt-3 space-y-1.5 text-[15px]" data-payment-info>
      {d.pix && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[#0f8a5f]"><Pix /></span>
          <b className="text-lg">{formatBRL(d.pix.cents)}</b> <span className="text-muted">no Pix</span>
          {d.pix.pct > 0 && <span className="rounded bg-[#0f8a5f] px-1.5 py-0.5 text-xs font-semibold text-white">{d.pix.pct.toLocaleString("pt-BR")}% de desconto</span>}
        </p>
      )}
      {d.card && (
        <p className="flex flex-wrap items-center gap-x-2">
          <span className="text-muted"><Card /></span>
          {d.card.n > 1
            ? <span>ou <b>{d.card.n}x de {formatBRL(d.card.perCents)}</b> {d.card.interestFree ? <span className="text-[#0f8a5f]">sem juros</span> : <span className="text-muted">no cartão</span>}</span>
            : <span>ou <b>{formatBRL(priceCents)}</b> à vista no cartão</span>}
        </p>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm text-[#2f5d8a] underline underline-offset-4" data-payment-more>
        {open ? "Fechar formas de pagamento" : "Ver formas de pagamento"}
      </button>
      {open && (
        <div className="mt-2 divide-y divide-line rounded-md border border-line bg-surface text-sm" data-payment-panel>
          {d.pix && <Row icon={<Pix />} title="Pix" text={d.pix.pct > 0 ? `${formatBRL(d.pix.cents)} à vista, com ${d.pix.pct.toLocaleString("pt-BR")}% de desconto` : `${formatBRL(d.pix.cents)} à vista`} />}
          {d.card && <Row icon={<Card />} title="Cartão de crédito" text={d.card.n > 1 ? `Em até ${d.card.n}x de ${formatBRL(d.card.perCents)}${d.card.interestFree ? " sem juros" : " (juros conforme a operadora)"}` : `${formatBRL(priceCents)} à vista`} />}
          {d.boleto && <Row icon={<Bill />} title="Boleto bancário" text={`${formatBRL(priceCents)} à vista · vencimento em ${d.boleto.dueDays} ${d.boleto.dueDays === 1 ? "dia" : "dias"}`} />}
          <p className="px-3 py-2.5 text-xs text-muted">
            {onlinePayment ? "Você escolhe a forma de pagamento ao finalizar o pedido." : "Você escolhe a forma de pagamento com o nosso comercial, depois da confirmação do pedido."} Valores por unidade; o frete é cotado à parte.
          </p>
        </div>
      )}
    </div>
  );
}

function Row({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="flex items-start gap-3 px-3 py-2.5"><span className="mt-0.5 text-muted">{icon}</span><span><b className="block font-medium">{title}</b><span className="text-muted">{text}</span></span></div>;
}
