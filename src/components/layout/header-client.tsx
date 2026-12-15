"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, MenuIcon, SearchIcon } from "@/components/ui/icons";

export function MobileNav({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  // O menu é renderizado direto no <body>: o cabeçalho usa desfoque de fundo (backdrop-blur), que prende
  // elementos "fixed" dentro da altura dele — por isso o menu ficava transparente sobre a página no celular.
  return (
    <>
      <button className="-ml-2 flex h-10 w-10 items-center justify-center lg:hidden" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <MenuIcon />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-canvas text-ink fade-in lg:hidden" data-mobile-menu role="dialog" aria-modal="true" aria-label="Menu">
          <div className="container flex h-16 items-center justify-end">
            <button className="flex h-10 w-10 items-center justify-center" aria-label="Fechar menu" onClick={() => setOpen(false)}><CloseIcon /></button>
          </div>
          <nav className="container mt-6 flex flex-col">
            {items.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="border-b border-line py-5 font-display text-3xl font-medium">{n.label}</Link>
            ))}
          </nav>
        </div>,
        document.body,
      )}
    </>
  );
}

export function SearchToggle() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  return (
    <>
      <button className="flex h-10 w-10 items-center justify-center rounded hover:bg-ink/5" aria-label="Buscar" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <SearchIcon />
      </button>
      {open && (
        <form
          role="search"
          className="absolute inset-x-0 top-full border-b border-line bg-canvas py-4 fade-in"
          onSubmit={(e) => { e.preventDefault(); const q = ref.current?.value.trim(); setOpen(false); router.push(q ? `/produtos?q=${encodeURIComponent(q)}` : "/produtos"); }}
        >
          <div className="container flex items-center gap-3">
            <SearchIcon className="text-muted" />
            <input ref={ref} name="q" placeholder="Buscar produtos (ex.: madeira, aço, 2,70 m)" className="h-10 flex-1 bg-transparent text-base outline-none placeholder:text-muted" aria-label="Buscar produtos" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
          </div>
        </form>
      )}
    </>
  );
}
