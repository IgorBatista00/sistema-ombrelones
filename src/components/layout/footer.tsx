import Link from "next/link";
import type { SiteSettings } from "@/modules/companies/site-settings";
import { formatCnpj } from "@/modules/companies/cnpj";
import { Logo } from "@/components/brand/logo";

export const POLICIES = [
  { slug: "politica-de-privacidade", label: "Política de privacidade" },
  { slug: "termos-comerciais", label: "Termos comerciais" },
  { slug: "politica-de-entrega", label: "Política de entrega" },
  { slug: "trocas-e-devolucoes", label: "Trocas e devoluções" },
];

const pending = <span className="text-canvas/50">[pendente]</span>;

export function Footer({ s, categories = [] }: { s: SiteSettings; categories?: { slug: string; name: string }[] }) {
  return (
    <footer id="contato" className="mt-24 bg-ink text-canvas [&_.label]:text-canvas/60">
      <div className="h-1 bg-brand" aria-hidden />
      <div className="container grid gap-12 py-16 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo tone="dark" className="h-8" alt={s.brandName} />
          <p className="mt-5 max-w-sm text-sm text-canvas/75">Especialistas em soluções de sombreamento. Ombrelones, guarda-sóis, bases e acessórios importados.</p>
        </div>
        {categories.length > 0 && (
          <nav aria-label="Categorias">
            <p className="label mb-4">Produtos</p>
            <ul className="space-y-2 text-sm">
              {categories.map((c) => <li key={c.slug}><Link className="text-canvas/85 hover:text-brand" href={`/categorias/${c.slug}`}>{c.name}</Link></li>)}
              <li><Link className="text-canvas/85 hover:text-brand" href="/produtos">Todos os produtos</Link></li>
            </ul>
          </nav>
        )}
        <div>
          <p className="label mb-4">Contato comercial</p>
          <ul className="space-y-2 text-sm">
            <li>{s.email ? <a className="underline decoration-canvas/30 underline-offset-4 hover:text-brand" href={`mailto:${s.email}`}>{s.email}</a> : <>E-mail {pending}</>}</li>
            <li>{s.phone ?? <>Telefone {pending}</>}</li>
            <li>{s.whatsapp ? <a className="underline decoration-canvas/30 underline-offset-4 hover:text-brand" href={`https://wa.me/${s.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener">WhatsApp</a> : <>WhatsApp {pending}</>}</li>
            {s.instagram && <li><a className="underline decoration-canvas/30 underline-offset-4 hover:text-brand" href={s.instagram} target="_blank" rel="noopener">Instagram</a></li>}
            {s.businessHours && <li className="text-canvas/70">{s.businessHours}</li>}
          </ul>
        </div>
        <div>
          <p className="label mb-4">Institucional</p>
          <ul className="space-y-2 text-sm">
            <li><Link className="text-canvas/85 hover:text-brand" href="/#sobre">Sobre nós</Link></li>
            {POLICIES.map((p) => <li key={p.slug}><Link className="text-canvas/85 hover:text-brand" href={`/institucional/${p.slug}`}>{p.label}</Link></li>)}
          </ul>
        </div>
      </div>
      <div className="border-t border-canvas/15">
        <div className="container flex flex-col gap-2 py-6 text-xs text-canvas/70 md:flex-row md:justify-between">
          <p>
            {s.legalName ?? "[RAZÃO SOCIAL]"} · CNPJ {s.cnpj ? formatCnpj(s.cnpj) : "[pendente]"}
            {s.address ? ` · ${s.address}` : " · Endereço [pendente]"}
          </p>
        </div>
      </div>
    </footer>
  );
}
