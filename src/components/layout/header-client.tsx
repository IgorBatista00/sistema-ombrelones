"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CameraIcon, ChatIcon, ChevronIcon, ClockIcon, CloseIcon, GridIcon, MailIcon, MenuIcon, PhoneIcon, UserIcon, WhatsIcon } from "@/components/ui/icons";

export type Contact = { whatsapp: string | null; whatsappHref: string | null; phone: string | null; email: string | null; hours: string | null; instagram: string | null };
export type Cat = { slug: string; name: string; imageUrl: string | null };
export type Account = { name: string | null; admin: boolean };

/** Menu suspenso simples: abre ao clicar, fecha ao clicar fora, com Esc ou ao trocar de página. */
function useDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return { open, setOpen, ref };
}

function ContactLinks({ c, onClick }: { c: Contact; onClick?: () => void }) {
  const row = "flex items-center gap-3 rounded px-3 py-2.5 text-sm hover:bg-ink/5";
  return (
    <>
      {c.whatsappHref && <a href={c.whatsappHref} target="_blank" rel="noopener" className={row} onClick={onClick} data-contact="whatsapp"><WhatsIcon className="text-[#1f8f4e]" /><span><span className="block font-medium">WhatsApp</span><span className="text-muted">{c.whatsapp}</span></span></a>}
      {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className={row} onClick={onClick}><PhoneIcon /><span><span className="block font-medium">Telefone</span><span className="text-muted">{c.phone}</span></span></a>}
      {c.email && <a href={`mailto:${c.email}`} className={row} onClick={onClick}><MailIcon /><span className="min-w-0"><span className="block font-medium">E-mail</span><span className="block truncate text-muted">{c.email}</span></span></a>}
      {c.instagram && <a href={c.instagram} target="_blank" rel="noopener" className={row} onClick={onClick}><CameraIcon /><span className="font-medium">Instagram</span></a>}
      {c.hours && <p className="flex items-start gap-3 px-3 py-2.5 text-sm text-muted"><ClockIcon className="mt-0.5 shrink-0" /><span>{c.hours}</span></p>}
      {!c.whatsappHref && !c.phone && !c.email && <p className="px-3 py-2.5 text-sm text-muted">Canais de atendimento em breve.</p>}
    </>
  );
}

export function ServiceMenu({ contact }: { contact: Contact }) {
  const d = useDropdown();
  return (
    <div ref={d.ref} className="relative">
      <button type="button" onClick={() => d.setOpen((o) => !o)} aria-expanded={d.open} aria-haspopup="true" className="flex h-11 items-center gap-2 rounded px-2.5 text-sm hover:bg-ink/5" data-header-service>
        <ChatIcon width={22} height={22} /><span className="font-medium">Atendimento</span>
      </button>
      {d.open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-md border border-line bg-surface p-2 shadow-xl fade-in" role="menu">
          <ContactLinks c={contact} onClick={() => d.setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function AccountMenu({ account, compact }: { account: Account; compact?: boolean }) {
  const d = useDropdown();
  const logged = account.name != null;
  const first = account.name?.split(" ")[0];
  const item = "block rounded px-3 py-2.5 text-sm hover:bg-ink/5";
  return (
    <div ref={d.ref} className="relative">
      <button type="button" onClick={() => d.setOpen((o) => !o)} aria-expanded={d.open} aria-haspopup="true" aria-label="Minha conta" className="flex h-11 items-center gap-2 rounded px-2.5 text-sm hover:bg-ink/5" data-header-account>
        <UserIcon width={22} height={22} />
        {!compact && <span className="text-left leading-tight"><span className="block text-[11px] text-muted">{logged ? `Olá, ${first}` : "Entre ou cadastre-se"}</span><span className="block font-medium">Minha conta</span></span>}
      </button>
      {d.open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-md border border-line bg-surface p-2 shadow-xl fade-in" role="menu">
          {logged ? (
            <>
              <Link href="/minha-conta" className={item}>Minha conta</Link>
              <Link href="/minha-conta/pedidos" className={item}>Meus pedidos</Link>
              <Link href="/carrinho" className={item}>Carrinho</Link>
              {account.admin && <Link href="/admin" className={item}>Painel administrativo</Link>}
              <form action="/api/auth/logout" method="post" onSubmit={async (e) => { e.preventDefault(); await fetch("/api/auth/logout", { method: "POST" }); window.location.assign("/"); }}>
                <button type="submit" className={`${item} w-full text-left text-muted`}>Sair</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/entrar" className="mb-1 flex h-10 items-center justify-center rounded bg-ink text-sm text-canvas">Entrar</Link>
              <Link href="/cadastro" className="flex h-10 items-center justify-center rounded border border-line text-sm">Criar cadastro</Link>
              <p className="px-1 pt-2 text-xs text-muted">Cadastro com CNPJ para comprar pelo site.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function CategoriesMenu({ categories }: { categories: Cat[] }) {
  const d = useDropdown();
  return (
    <div ref={d.ref} className="relative">
      <button type="button" onClick={() => d.setOpen((o) => !o)} aria-expanded={d.open} aria-haspopup="true" className="flex h-12 items-center gap-2 pr-2 text-sm font-semibold" data-header-all-categories>
        <GridIcon /> Todas as categorias
      </button>
      {d.open && (
        <div className="absolute left-0 top-full z-50 w-[min(640px,90vw)] rounded-b-md border border-line bg-surface p-3 shadow-xl fade-in" role="menu">
          <div className="grid gap-1 sm:grid-cols-2">
            {categories.map((c) => (
              <Link key={c.slug} href={`/categorias/${c.slug}`} className="flex items-center gap-3 rounded p-2 text-sm hover:bg-ink/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.imageUrl ? <img src={c.imageUrl} alt="" className="h-11 w-11 rounded object-cover" /> : <span className="h-11 w-11 rounded bg-tint" />}
                <span className="font-medium">{c.name}</span>
              </Link>
            ))}
            <Link href="/produtos" className="flex items-center gap-2 rounded p-2 text-sm text-muted hover:bg-ink/5">Ver todos os produtos <ChevronIcon width={14} /></Link>
          </div>
        </div>
      )}
    </div>
  );
}

/** Celular: menu em tela cheia com categorias, páginas, atendimento e conta. */
export function MobileNav({ categories, links, contact, account, promo }: { categories: Cat[]; links: { href: string; label: string }[]; contact: Contact; account: Account; promo: { label: string; href: string } | null }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  const close = () => setOpen(false);
  return (
    <>
      <button className="-ml-2 flex h-11 w-11 items-center justify-center lg:hidden" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)} data-header-menu>
        <MenuIcon width={24} height={24} />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-canvas text-ink fade-in lg:hidden" data-mobile-menu role="dialog" aria-modal="true" aria-label="Menu">
          <div className="container flex h-16 items-center justify-between border-b border-line">
            <span className="text-sm font-semibold uppercase tracking-label text-muted">Menu</span>
            <button className="flex h-11 w-11 items-center justify-center" aria-label="Fechar menu" onClick={close}><CloseIcon width={24} height={24} /></button>
          </div>
          <div className="container py-5">
            {promo && <Link href={promo.href} onClick={close} className="mb-5 flex h-12 items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-ink">{promo.label}</Link>}
            <div className="mb-6 grid grid-cols-2 gap-2">
              {account.name
                ? <><Link href="/minha-conta" onClick={close} className="flex h-11 items-center justify-center rounded bg-ink text-sm text-canvas">Minha conta</Link><Link href="/minha-conta/pedidos" onClick={close} className="flex h-11 items-center justify-center rounded border border-line text-sm">Meus pedidos</Link></>
                : <><Link href="/entrar" onClick={close} className="flex h-11 items-center justify-center rounded bg-ink text-sm text-canvas">Entrar</Link><Link href="/cadastro" onClick={close} className="flex h-11 items-center justify-center rounded border border-line text-sm">Criar cadastro</Link></>}
            </div>
            <p className="label mb-2">Categorias</p>
            <nav className="mb-6 flex flex-col">
              {categories.map((c) => <Link key={c.slug} href={`/categorias/${c.slug}`} onClick={close} className="flex items-center justify-between border-b border-line py-3.5 text-base font-medium">{c.name}<ChevronIcon width={16} className="text-muted" /></Link>)}
            </nav>
            <nav className="mb-6 flex flex-col">
              {links.map((n) => <Link key={n.href} href={n.href} onClick={close} className="border-b border-line py-3.5 text-base">{n.label}</Link>)}
            </nav>
            <p className="label mb-2">Atendimento</p>
            <div className="-mx-3"><ContactLinks c={contact} onClick={close} /></div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
