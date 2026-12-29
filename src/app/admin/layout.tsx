import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getViewer } from "@/modules/auth/session";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { AdminNav } from "@/components/admin/nav";
import { AdminMobileNav } from "@/components/admin/mobile-nav";
import { TableLabels } from "@/components/admin/table-labels";
import { allowedMenuGroups } from "@/modules/admin/menu";
import { levelLabel } from "@/modules/admin-users/levels";

export const metadata: Metadata = { title: "Painel", robots: { index: false, follow: false } };



export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v.user) redirect("/entrar?next=/admin");
  if (!v.admin) redirect("/");
  if (v.user.mustChangePassword) redirect("/trocar-senha");
  // usuário Apresentação (TV): só o Painel, em tela cheia, sem menu
  if (v.admin.level === "APRESENTACAO") {
    const path = (await headers()).get("x-pathname") ?? "";
    if (path && !path.startsWith("/admin/painel")) redirect("/admin/painel");
    return <div className="min-h-dvh bg-[#f4f2ee]"><main id="conteudo" className="admin-main tv-main min-w-0 px-4 py-5 md:p-10">{children}</main></div>;
  }
  const s = await getSiteSettings();
  const groups = allowedMenuGroups(v.admin.permissions, v.admin.hiddenTabs, v.admin.level);
  return (
    <div className="flex min-h-dvh bg-[#f4f2ee] print:block print:bg-white">
      <aside className="sticky top-0 hidden print:!hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface md:flex">
        <div className="px-6 py-6"><Link href="/admin" aria-label={`${s.brandName} — painel`}><Logo className="h-6" alt={s.brandName} /></Link><p className="label mt-2">Painel administrativo</p></div>
        <AdminNav groups={groups} />
        <div className="mt-auto border-t border-line px-6 py-4 text-xs text-muted">{v.user.name} · {levelLabel(v.admin.level)}<br /><Link href="/trocar-senha" className="link">Minha senha</Link> · <Link href="/" className="link">Ver loja</Link></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminMobileNav groups={groups} logo={<Logo className="!h-[18px]" alt={s.brandName} />}
          footer={<>{v.user.name} · {levelLabel(v.admin.level)}<br /><Link href="/trocar-senha" className="link">Minha senha</Link> · <Link href="/" className="link">Ver loja</Link></>} />
        <main id="conteudo" className="admin-main min-w-0 flex-1 px-4 py-5 md:p-10 print:p-0">{children}</main>
        <TableLabels />
      </div>
    </div>
  );
}
