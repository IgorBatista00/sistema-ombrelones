import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/modules/auth/session";
import { AuthShell } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/register-form";
import { LogoutButton } from "@/components/account/account-actions";

export const metadata: Metadata = { title: "Cadastro", robots: { index: false } };

export default async function RegisterPage() {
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
    <AuthShell eyebrow="Cadastro" title="Faça seu cadastro" intro="Informe o CNPJ para comprar pelo site. Sem pedido mínimo.">
      <RegisterForm />
    </AuthShell>
  );
}
