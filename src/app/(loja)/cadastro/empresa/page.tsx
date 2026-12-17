import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/modules/auth/session";
import { AuthShell } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/register-form";
import { Notice } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Dados da empresa", robots: { index: false } };

/** Depois de entrar com o Google: falta informar o CNPJ para liberar as compras. */
export default async function CompanyStepPage({ searchParams }: { searchParams: Promise<{ next?: string; novo?: string }> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/produtos";
  if (!viewer.user) redirect(`/entrar?next=${encodeURIComponent(`/cadastro/empresa?next=${encodeURIComponent(next)}`)}`);
  if (!viewer.needsCompany) redirect(viewer.admin ? "/admin" : next);
  return (
    <AuthShell eyebrow="Cadastro" title="Falta só o CNPJ da empresa" intro={<>Olá, <strong className="text-ink">{viewer.user.name.split(" ")[0]}</strong>! Sua conta foi criada com o Google ({viewer.user.email}). Para comprar, informe a empresa: consultamos a Receita Federal e preenchemos o resto.</>}>
      {sp.novo && <div className="mb-6"><Notice tone="success">Conta criada com o Google. Não precisa de senha: da próxima vez, é só tocar em “Continuar com o Google”.</Notice></div>}
      <Suspense><RegisterForm mode="company" /></Suspense>
    </AuthShell>
  );
}
