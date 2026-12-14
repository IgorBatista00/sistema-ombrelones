import Link from "next/link";
import { getViewer } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { BagIcon, UserIcon } from "@/components/ui/icons";
import { MobileNav, SearchToggle } from "./header-client";
import { Logo } from "@/components/brand/logo";

export const NAV = [
  { href: "/", label: "Início" },
  { href: "/produtos", label: "Produtos" },
  { href: "/#sobre", label: "Sobre Nós" },
  { href: "/#contato", label: "Contato" },
];

export async function Header({ brandName }: { brandName: string }) {
  const viewer = await getViewer();
  const cartCount = viewer.user && viewer.company
    ? await db.cartItem.count({ where: { cart: { userId: viewer.user.id, companyId: viewer.company.id } } })
    : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/90 backdrop-blur supports-[backdrop-filter]:bg-canvas/80">
      {!viewer.user && (
        <div className="bg-ink text-canvas">
          <p className="container flex h-9 items-center justify-center gap-2 text-center text-xs">
            <span className="hidden sm:inline">Especialistas em soluções de sombreamento.</span>
            <Link href="/cadastro" className="underline decoration-brand underline-offset-4 hover:text-brand">Cadastre-se e compre pelo site</Link>
          </p>
        </div>
      )}
      <div className="container flex h-16 items-center gap-2 sm:gap-6 md:h-20">
        <MobileNav items={NAV} />
        <Link href="/" className="flex min-w-0 shrink items-center" aria-label={`${brandName} — início`}>
          <Logo className="h-6 max-w-full object-contain object-left sm:h-7 md:h-8" alt={brandName} />
        </Link>
        <nav aria-label="Principal" className="ml-8 hidden gap-8 text-sm font-medium lg:flex">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="text-ink/75 transition-colors hover:text-ink">{n.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <SearchToggle />
          <Link href={viewer.user ? "/minha-conta" : "/entrar"} className="flex h-10 items-center gap-2 rounded px-2.5 text-sm hover:bg-ink/5" aria-label="Minha conta">
            <UserIcon />
            <span className="hidden max-w-36 truncate md:inline">{viewer.user ? viewer.user.name.split(" ")[0] : "Entrar"}</span>
          </Link>
          <Link href="/carrinho" className="relative flex h-10 w-10 items-center justify-center rounded hover:bg-ink/5" aria-label={`Carrinho, ${cartCount} itens`}>
            <BagIcon />
            {cartCount > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-ink">{cartCount}</span>}
          </Link>
        </div>
      </div>
      {viewer.user && !viewer.canBuy && !viewer.admin && (
        <div className="border-t border-line/70 bg-warning/5 py-2 text-center text-xs text-muted">
          {!viewer.user.emailVerified
            ? "Confirme seu e-mail para liberar as compras."
            : viewer.company?.status === "UNDER_REVIEW"
              ? "Seu cadastro está em análise. Nossa equipe retornará em breve."
              : "As compras pela sua conta estão temporariamente indisponíveis. Fale com o comercial."}
        </div>
      )}
    </header>
  );
}
