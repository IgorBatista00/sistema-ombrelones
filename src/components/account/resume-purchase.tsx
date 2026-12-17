"use client";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";

const KEY = "ombrelar:retomar-compra";
const safe = (p: string | null) => (p && p.startsWith("/") && !p.startsWith("//") ? p : null);

/** Guarda a página do produto onde a compra começou (para voltar depois de criar a conta). */
export function rememberPurchase(next: string | null) {
  const p = safe(next);
  try { if (p) localStorage.setItem(KEY, p); } catch { /* sem armazenamento: segue sem retomar */ }
}

/** Botão "voltar ao produto" depois de confirmar o e-mail; sem compra pendente mostra "Ver produtos". */
export function ResumePurchaseButton() {
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => { try { setTo(safe(localStorage.getItem(KEY))); } catch { /* ignora */ } }, []);
  return to
    ? <ButtonLink href={to} variant="brand" className="mt-8 w-full" onClick={() => { try { localStorage.removeItem(KEY); } catch { /* ignora */ } }}>Voltar ao produto e concluir a compra</ButtonLink>
    : <ButtonLink href="/produtos" className="mt-8 w-full">Ver produtos</ButtonLink>;
}
