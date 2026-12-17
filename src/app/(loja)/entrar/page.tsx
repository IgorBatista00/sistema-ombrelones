import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/account/auth-shell";
import { LoginForm } from "@/components/account/simple-forms";
import { GoogleButton } from "@/components/account/google-button";
import { Notice } from "@/components/ui/misc";
import { isGoogleConfigured } from "@/modules/auth/google";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

const GOOGLE_ERRORS: Record<string, string> = {
  "google-cancelado": "O login com o Google foi cancelado.",
  "google-expirado": "O login com o Google demorou demais ou foi aberto em outra aba. Tente de novo.",
  "google-pendente": "O login com o Google ainda não está disponível. Entre com e-mail e senha.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ redefinida?: string; next?: string; motivo?: string; erro?: string; det?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : null;
  const err = sp.erro ? (sp.erro === "google" ? sp.det?.slice(0, 200) : GOOGLE_ERRORS[sp.erro]) : null;
  return (
    <AuthShell eyebrow="Área do cliente" title={sp.motivo === "compra" ? "Entre para comprar" : "Entrar"}
      intro={sp.motivo === "compra" ? "Entre na sua conta ou crie o cadastro da empresa. Depois voltamos para o produto com o item no carrinho." : undefined}>
      {sp.redefinida && <div className="mb-6"><Notice tone="success">Senha redefinida. Entre com a nova senha.</Notice></div>}
      {err && <div className="mb-6"><Notice tone="danger">{err}</Notice></div>}
      {isGoogleConfigured() && <GoogleButton next={next} />}
      <Suspense><LoginForm /></Suspense>
    </AuthShell>
  );
}
