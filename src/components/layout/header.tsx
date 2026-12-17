import Link from "next/link";
import { getViewer } from "@/modules/auth/session";
import { db } from "@/lib/db";
import type { SiteSettings } from "@/modules/companies/site-settings";
import { BagIcon, SearchIcon } from "@/components/ui/icons";
import { AccountMenu, CategoriesMenu, MobileNav, ServiceMenu, type Cat, type Contact } from "./header-client";
import { Logo } from "@/components/brand/logo";

/** Páginas institucionais do menu. */
export const NAV = [
  { href: "/produtos", label: "Todos os produtos" },
  { href: "/#sobre", label: "Sobre nós" },
  { href: "/#contato", label: "Contato" },
];

/** Link do WhatsApp com mensagem inicial (número só com dígitos, com DDI). */
export function whatsappHref(n: string | null | undefined, text = "Olá! Vim pelo site da Ombrelar e gostaria de atendimento.") {
  const d = (n ?? "").replace(/\D/g, "");
  return d.length >= 10 ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
}

function SearchBox({ className = "", id }: { className?: string; id: string }) {
  return (
    <form role="search" action="/produtos" className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">Buscar produtos</label>
      <input id={id} name="q" type="search" placeholder="O que você procura? Ex.: ombrelone 3 m, base, madeira"
        className="h-11 w-full rounded-full border border-line bg-tint/60 pl-5 pr-12 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-ink focus:bg-surface" />
      <button type="submit" aria-label="Buscar" className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-ink/5"><SearchIcon width={20} height={20} /></button>
    </form>
  );
}

export async function Header({ s, categories }: { s: SiteSettings; categories: Cat[] }) {
  const viewer = await getViewer();
  const cartCount = viewer.user && viewer.company
    ? await db.cartItem.count({ where: { cart: { userId: viewer.user.id, companyId: viewer.company.id } } })
    : 0;
  const contact: Contact = { whatsapp: s.whatsapp ? formatPhone(s.whatsapp) : null, whatsappHref: whatsappHref(s.whatsapp), phone: s.phone, email: s.email, hours: s.businessHours, instagram: s.instagram };
  const account = { name: viewer.user?.name ?? null, admin: viewer.admin != null };
  const promo = s.promo ? { label: s.promo.navLabel, href: s.promo.navLink } : null;
  const navCats = categories.slice(0, 5);
  const cart = (
    <Link href="/carrinho" className="relative flex h-11 items-center gap-2 rounded px-2.5 hover:bg-ink/5" aria-label={`Carrinho, ${cartCount} ${cartCount === 1 ? "item" : "itens"}`} data-header-cart>
      <BagIcon width={24} height={24} />
      <span className="absolute left-6 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-brand-ink">{cartCount}</span>
      <span className="hidden text-sm font-medium xl:inline">Carrinho</span>
    </Link>
  );

  return (
    <>
      {/* faixa do topo: promoção/condição em destaque (editável em Configurações) */}
      {(s.promo || !viewer.user) && (
        <div className="bg-ink text-canvas" data-header-promo-bar>
          <p className="container flex min-h-9 flex-wrap items-center justify-center gap-x-3 py-1.5 text-center text-xs sm:text-[13px]">
            {s.promo && <Link href={s.promo.barLink} className="font-medium hover:text-brand">{s.promo.barText}</Link>}
            {s.promo && !viewer.user && <span className="hidden text-canvas/40 sm:inline" aria-hidden>•</span>}
            {!viewer.user && <Link href="/cadastro" className="underline decoration-brand underline-offset-4 hover:text-brand">Cadastre-se e compre pelo site</Link>}
          </p>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/85">
        {/* linha principal: busca · logo · atendimento, conta e carrinho */}
        <div className="container grid h-16 grid-cols-[auto_1fr_auto] items-center gap-2 md:h-20 lg:grid-cols-[1fr_auto_1fr] lg:gap-8">
          <div className="flex items-center">
            <MobileNav categories={categories} links={NAV} contact={contact} account={account} promo={promo} />
            <SearchBox id="busca-topo" className="hidden w-full max-w-md lg:block" />
          </div>
          <Link href="/" className="flex min-w-0 items-center justify-self-start lg:justify-self-center" aria-label={`${s.brandName} — início`}>
            <Logo className="h-6 max-w-full object-contain sm:h-7 md:h-8" alt={s.brandName} />
          </Link>
          <div className="flex items-center justify-end gap-0.5 md:gap-1">
            <div className="hidden lg:block"><ServiceMenu contact={contact} /></div>
            <div className="hidden md:block"><AccountMenu account={account} /></div>
            <div className="md:hidden"><AccountMenu account={account} compact /></div>
            {cart}
          </div>
        </div>
        {/* menu de categorias (computador) */}
        <nav aria-label="Categorias" className="hidden border-t border-line/70 lg:block">
          <div className="container flex items-center gap-6">
            <CategoriesMenu categories={categories} />
            <div className="flex min-w-0 flex-1 items-center gap-6 overflow-hidden text-sm font-medium">
              {navCats.map((c) => <Link key={c.slug} href={`/categorias/${c.slug}`} className="whitespace-nowrap py-3.5 text-ink/80 transition-colors hover:text-ink">{c.name}</Link>)}
              <Link href="/#sobre" className="whitespace-nowrap py-3.5 text-ink/80 hover:text-ink">Sobre nós</Link>
            </div>
            {promo && <Link href={promo.href} className="my-2 flex h-9 shrink-0 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-brand-ink transition-opacity hover:opacity-90" data-header-promo>{promo.label}</Link>}
          </div>
        </nav>
        {viewer.user && !viewer.canBuy && !viewer.admin && (
          <div className="border-t border-line/70 bg-warning/5 py-2 text-center text-xs text-muted">
            {viewer.needsCompany
              ? <>Falta informar o CNPJ da sua empresa para liberar as compras. <Link href="/cadastro/empresa" className="link text-ink">Completar cadastro</Link></>
              : !viewer.user.emailVerified
              ? "Confirme seu e-mail para liberar as compras."
              : viewer.company?.status === "UNDER_REVIEW"
                ? "Seu cadastro está em análise. Nossa equipe retornará em breve."
                : "As compras pela sua conta estão temporariamente indisponíveis. Fale com o comercial."}
          </div>
        )}
      </header>
      {/* busca sempre visível no celular (abaixo do topo, sem ocupar a barra fixa) */}
      <div className="container border-b border-line/70 py-2.5 lg:hidden"><SearchBox id="busca-celular" /></div>
    </>
  );
}

/** 5537991800607 → (37) 99180-0607 (para exibir). */
function formatPhone(n: string) {
  const d = n.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return n;
}
