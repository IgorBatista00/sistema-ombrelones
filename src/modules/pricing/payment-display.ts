/**
 * Condições de pagamento exibidas na loja (regras puras).
 * Só mostra o que está ligado e configurado em Admin › Configurações › Condições comerciais:
 * nada de "sem juros" ou "desconto no Pix" que a empresa não oferece.
 */
export type PaymentDisplayConfig = {
  methods: ("PIX" | "BOLETO" | "CREDIT_CARD")[];
  pixDiscountPct: number;       // 0 = sem desconto
  maxInstallments: number;      // 1 = só à vista
  interestFree: boolean;        // parcelas sem juros?
  minInstallmentCents: number;  // valor mínimo de cada parcela (0 = sem mínimo)
  boletoDueDays: number;
};

export type PaymentDisplay = {
  pix: { cents: number; pct: number } | null;           // preço no Pix (com desconto) ou null se Pix desligado
  card: { n: number; perCents: number; interestFree: boolean } | null; // melhor parcelamento possível
  boleto: { dueDays: number } | null;
};

export function paymentDisplay(priceCents: number, cfg: PaymentDisplayConfig | null): PaymentDisplay {
  if (!cfg || priceCents <= 0) return { pix: null, card: null, boleto: null };
  const on = (m: PaymentDisplayConfig["methods"][number]) => cfg.methods.includes(m);
  const pct = Math.min(Math.max(cfg.pixDiscountPct || 0, 0), 30);
  const pix = on("PIX") ? { cents: Math.round(priceCents * (1 - pct / 100)), pct } : null;
  let card: PaymentDisplay["card"] = null;
  if (on("CREDIT_CARD")) {
    let n = Math.max(1, Math.min(12, Math.floor(cfg.maxInstallments || 1)));
    if (cfg.minInstallmentCents > 0) n = Math.max(1, Math.min(n, Math.floor(priceCents / cfg.minInstallmentCents)));
    card = { n, perCents: Math.ceil(priceCents / n), interestFree: cfg.interestFree };
  }
  return { pix, card, boleto: on("BOLETO") ? { dueDays: cfg.boletoDueDays || 3 } : null };
}
