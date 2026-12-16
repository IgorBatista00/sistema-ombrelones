"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { MenuItem } from "@/modules/admin/menu";
import { AdminNav } from "@/components/admin/nav";

type Group = { label: string; items: MenuItem[] };

/** Celular: barra fixa no topo (logo + página atual + Menu) e menu em tela cheia, por setor. */
export function AdminMobileNav({ groups, logo, footer }: { groups: Group[]; logo: React.ReactNode; footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); };
  }, [open]);
  const items = groups.flatMap((g) => g.items);
  const current = items.filter((i) => (i.href === "/admin" ? path === i.href : path === i.href || path.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur md:hidden print:hidden" data-admin-topbar>
        <Link href="/admin" className="shrink-0" aria-label="Início do painel">{logo}</Link>
        <span className="min-w-0 flex-1 truncate border-l border-line pl-3 text-sm font-medium">{current?.label ?? ""}</span>
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu-celular"
          className="inline-flex h-10 items-center gap-2 rounded border border-line px-3 text-sm" data-admin-menu-button>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          Menu
        </button>
      </header>
      {open && (
        <div id="menu-celular" role="dialog" aria-modal="true" aria-label="Menu do painel" className="fixed inset-0 z-50 flex flex-col bg-surface md:hidden" data-admin-menu>
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
            {logo}
            <button type="button" onClick={() => setOpen(false)} className="inline-flex h-10 items-center gap-2 rounded border border-line px-3 text-sm" aria-label="Fechar menu">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              Fechar
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pt-4"><AdminNav groups={groups} large /></div>
          <div className="shrink-0 border-t border-line px-6 py-4 text-sm text-muted">{footer}</div>
        </div>
      )}
    </>
  );
}
