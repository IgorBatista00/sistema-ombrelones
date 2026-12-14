import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/modules/auth/session";
import { AuthShell } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/register-form";

export const metadata: Metadata = { title: "Cadastro", robots: { index: false } };

export default async function RegisterPage() {
  if ((await getViewer()).user) redirect("/minha-conta");
  return (
    <AuthShell eyebrow="Cadastro" title="Faça seu cadastro" intro="Informe o CNPJ para liberar os preços. Sem pedido mínimo.">
      <RegisterForm />
    </AuthShell>
  );
}
