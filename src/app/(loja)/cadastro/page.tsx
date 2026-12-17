import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/modules/auth/session";
import { AuthShell } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/register-form";
import { GoogleButton } from "@/components/account/google-button";
import { isGoogleConfigured } from "@/modules/auth/google";
import { Suspense } from "react";
import { LogoutButton } from "@/components/account/account-actions";

export const metadata: Metadata = { title: "Cadastro", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; motivo?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : null;
  const viewer = await getViewer();
  if (viewer.user) {
    // Já existe uma sessão neste navegador: avisa de quem é, em vez de redirecionar sem explicação.
    return (
      <AuthShell eyebrow="Cadastro" title="Você já está conectado" intro={<>Este navegador está conectado como <strong className="text-ink">{viewer.user.email}</strong>{viewer.admin ? " (administrador)" : ""}. Para cadastrar outra empresa, saia desta conta primeiro.</>}>
        <div className="flex flex-wrap items-center gap-4">
          <LogoutButton />
          <Link href={viewer.admin ? "/admin" : "/minha-conta"} className="link text-sm">{viewer.admin ? "Ir para o painel" : "Ir para minha conta"}</Link>
        </div>
      </AuthShell>
    );
  }
  return (
    <AuthShell eyebrow="Cadastro" title="Faça seu cadastro" intro={sp.motivo === "compra" ? "Crie o cadastro da empresa para concluir a compra. Depois voltamos para o produto." : "Informe o CNPJ para comprar pelo site. Sem pedido mínimo."}>
      {isGoogleConfigured() && <GoogleButton next={next} label="Cadastrar com o Google" />}
      <Suspense><RegisterForm /></Suspense>
    </AuthShell>
  );
}
