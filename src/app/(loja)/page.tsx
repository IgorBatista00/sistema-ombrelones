import Image from "next/image";
import Link from "next/link";
import { getViewer } from "@/modules/auth/session";
import { listCategories, listFeatured } from "@/modules/catalog/queries";
import { getSiteSettings, instagramUrl } from "@/modules/companies/site-settings";
import { ProductCard } from "@/components/catalog/product-card";
import { ButtonLink } from "@/components/ui/button";
import { ImagePlaceholder, SectionTitle } from "@/components/ui/misc";
import { ArrowIcon } from "@/components/ui/icons";
import { BrandSymbol } from "@/components/brand/logo";
import type { Metadata } from "next";
import { isPlaceholder, ldJson, siteUrl } from "@/lib/seo";
import { activeBanners } from "@/modules/marketing/banners";
import { getVolumePrices } from "@/modules/pricing";
import { HeroCarousel, type Slide } from "@/components/shop/hero-carousel";
import { ChatIcon, LockIcon, BagIcon } from "@/components/ui/icons";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Dados da empresa para o Google — só publicados quando a marca e os dados reais estiverem cadastrados (nada inventado). */
function orgLd(s: Awaited<ReturnType<typeof getSiteSettings>>) {
  if (isPlaceholder(s.brandName)) return null;
  const contact = s.phone || s.email ? [{ "@type": "ContactPoint", contactType: "sales", areaServed: "BR", availableLanguage: "Portuguese", ...(s.phone ? { telephone: s.phone } : {}), ...(s.email ? { email: s.email } : {}) }] : undefined;
  return [
    { "@context": "https://schema.org", "@type": "Organization", name: s.brandName, url: siteUrl(), logo: `${siteUrl()}/marca/logo-ombrelar.svg`, ...(s.legalName ? { legalName: s.legalName } : {}), ...(s.cnpj ? { taxID: s.cnpj } : {}), ...(s.address ? { address: s.address } : {}), ...(contact ? { contactPoint: contact } : {}), ...(instagramUrl(s.instagram) ? { sameAs: [instagramUrl(s.instagram)] } : {}), description: "Empresa especializada em soluções para sombreamento: ombrelones, guarda-sóis, bases e acessórios importados." },
    { "@context": "https://schema.org", "@type": "WebSite", name: s.brandName, url: siteUrl(), inLanguage: "pt-BR" },
  ];
}

const BENEFITS = [
  { title: "Compra direta pelo site", text: "Monte seu pedido e finalize online, a qualquer hora." },
  { title: "Especialistas em sombreamento", text: "Ombrelones, guarda-sóis, bases e acessórios importados." },
  { title: "Catálogo completo", text: "Todos os modelos com ficha técnica detalhada." },
  { title: "Sem pedido mínimo", text: "Compre a quantidade que o seu espaço precisa." },
  { title: "Atendimento especializado", text: "Ajudamos a escolher o modelo, o tamanho e a quantidade certos." },
];

export default async function HomePage() {
  const viewer = await getViewer();
  const [categories, featured, settings, banners] = await Promise.all([listCategories(), listFeatured(viewer.canSeePrices), getSiteSettings(), activeBanners()]);
  const locked = !viewer.canSeePrices;

  // Carrossel: banners do painel; sem banners, os produtos em destaque que têm foto (dados reais)
  const withPhoto = featured.filter((p) => p.image).slice(0, 5);
  const volume = withPhoto.length ? await getVolumePrices(withPhoto.map((p) => p.variantId)) : new Map<string, number>();
  const catSlug = new Map(categories.map((c) => [c.name, c.slug]));
  const slides: Slide[] = banners.length
    ? banners.map((b) => ({ kind: "banner", id: b.id, imageUrl: b.imageUrl, mobileImageUrl: b.mobileImageUrl, alt: b.alt, href: b.href }))
    : withPhoto.map((p) => ({
        kind: "product", id: p.id, slug: p.slug, name: p.name, category: p.category.name, categorySlug: catSlug.get(p.category.name) ?? "",
        imageUrl: p.image!.url, imageAlt: p.image!.alt, priceCents: p.priceCents,
        volumeNote: p.priceCents != null && (volume.get(p.variantId) ?? p.priceCents) < p.priceCents,
      }));
  const perks = [
    { icon: <BagIcon width={26} height={26} />, title: "Desconto por quantidade", text: "A partir de 3 itens no carrinho, de qualquer produto, automático" },
    { icon: <ChatIcon width={26} height={26} />, title: "Atendimento especializado", text: settings.businessHours ? `WhatsApp e telefone · ${settings.businessHours}` : "Ajudamos a escolher o modelo e o tamanho" },
    { icon: <LockIcon width={26} height={26} />, title: "Compre pelo site", text: "Cadastro com CNPJ e pedido online, sem pedido mínimo" },
    { icon: <ArrowIcon width={26} height={26} />, title: "Somos importadores", text: "Ombrelones, guarda-sóis, bases e acessórios" },
  ];

  const org = orgLd(settings);
  return (
    <>
      {org && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(org) }} />}
      {slides.length > 0 ? <><h1 className="sr-only">{settings.brandName}: ombrelones, guarda-sóis, bases e acessórios</h1><HeroCarousel slides={slides} /></> : (
      <>
      {/* Banner principal — identidade Ombrelar: azul-marinho, símbolo de raios de sol em laranja */}
      <section className="relative overflow-hidden bg-ink text-canvas">
        <BrandSymbol className="pointer-events-none absolute -bottom-10 right-[-4%] hidden h-auto w-[56%] max-w-[860px] md:block" />
        <div className="container relative flex flex-col justify-center pb-0 pt-16 md:min-h-[640px] md:py-28">
          <div className="max-w-2xl fade-in">
            <p className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-label text-brand"><span className="h-0.5 w-8 bg-brand" aria-hidden />Especialistas em soluções de sombreamento</p>
            <h1 className="text-[2.6rem] font-semibold leading-[1.04] md:text-[4.2rem]">Sombra e conforto <span className="text-brand">para o seu espaço.</span></h1>
            <p className="mt-6 max-w-xl text-base text-canvas/80 md:text-lg">
              Conheça nossa linha de ombrelones, guarda-sóis, bases e acessórios importados. Veja os preços e compre direto pelo site.
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/produtos" variant="brand">Explorar produtos</ButtonLink>
              {!viewer.user && <ButtonLink href="/cadastro" variant="onDark">Fazer meu cadastro</ButtonLink>}
            </div>
          </div>
          {/* no celular o símbolo fica abaixo do texto, sem cobrir os botões */}
          <BrandSymbol className="mx-auto mt-14 h-auto w-[88%] max-w-[420px] translate-y-2 md:hidden" />
        </div>
        <div className="h-1.5 bg-brand" aria-hidden />
      </section>

      </>
      )}

      {/* Vantagens (só o que é real) */}
      <section className="border-b border-line/70 bg-surface" aria-label="Vantagens" data-home-perks>
        <div className="container grid grid-cols-2 gap-x-4 gap-y-5 py-6 lg:grid-cols-4">
          {perks.map((p) => (
            <div key={p.title} className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 text-brand">{p.icon}</span>
              <span><span className="block text-sm font-semibold">{p.title}</span><span className="block text-xs text-muted sm:text-[13px]">{p.text}</span></span>
            </div>
          ))}
        </div>
      </section>

      {/* Categorias */}
      <section className="container py-20 md:py-28">
        <SectionTitle eyebrow="Linhas" title="Categorias" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
          {categories.map((c) => (
            <Link key={c.id} href={`/categorias/${c.slug}`} className="group">
              <div className="relative aspect-[3/4] overflow-hidden rounded">
                {c.imageUrl
                  ? <Image src={c.imageUrl} alt={c.name} fill sizes="(min-width:768px) 25vw, 50vw" className="object-cover transition-transform duration-700 ease-soft group-hover:scale-[1.03]" />
                  : <ImagePlaceholder label={`Imagem da categoria ${c.name} pendente`} />}
              </div>
              <div className="mt-4 flex items-center justify-between">
                <h3 className="font-sans text-sm font-medium md:text-[15px]">{c.name}</h3>
                <ArrowIcon width={16} className="text-brand transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Destaques */}
      {featured.length > 0 && (
        <section className="container pb-20 md:pb-28">
          <SectionTitle eyebrow="Seleção" title="Produtos em destaque" action={<Link href="/produtos" className="link hidden text-sm md:inline">Ver catálogo</Link>} />
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 md:gap-x-6">
            {featured.map((p) => <ProductCard key={p.id} p={p} locked={locked} />)}
          </div>
        </section>
      )}

      {/* Benefícios */}
      <section className="bg-tint">
        <div className="container grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-5 lg:gap-8">
          {BENEFITS.map((b, i) => (
            <div key={b.title} className="border-t-2 border-brand pt-5">
              <p className="text-sm font-semibold tabular-nums text-ink">0{i + 1}</p>
              <h3 className="mt-3 font-sans text-[15px] font-semibold">{b.title}</h3>
              <p className="mt-2 text-sm text-muted">{b.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sobre */}
      <section id="sobre" className="container grid gap-10 py-20 md:grid-cols-2 md:py-28">
        <div>
          <p className="label mb-3 flex items-center gap-3"><span className="h-0.5 w-6 bg-brand" aria-hidden />Sobre nós</p>
          <h2 className="text-3xl font-semibold md:text-4xl">{settings.brandName}</h2>
        </div>
        <div className="space-y-4 text-muted">
          {settings.about
            ? settings.about.split("\n").map((p, i) => <p key={i}>{p}</p>)
            : <p>[Texto institucional pendente — edite em Admin › Configurações › Dados empresariais.]</p>}
          {locked && <Link href="/cadastro" className="link inline-block pt-2 text-ink">Faça seu cadastro</Link>}
        </div>
      </section>
    </>
  );
}
