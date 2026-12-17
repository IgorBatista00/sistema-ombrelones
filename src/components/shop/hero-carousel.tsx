"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBRL } from "@/lib/money";
import { ArrowIcon, ChevronIcon } from "@/components/ui/icons";

export type BannerSlide = { kind: "banner"; id: string; imageUrl: string; mobileImageUrl: string | null; alt: string; href: string | null };
export type ProductSlide = { kind: "product"; id: string; slug: string; name: string; category: string; categorySlug: string; imageUrl: string; imageAlt: string; priceCents: number | null; volumeNote: boolean };
export type Slide = BannerSlide | ProductSlide;

const INTERVAL = 6000;

/**
 * Carrossel da página inicial: banners cadastrados no painel ou, sem banners, os produtos em destaque
 * (foto, nome e preço reais). Passa sozinho a cada 6 s, pausa com o mouse em cima ou com o foco,
 * tem setas, bolinhas e deslize no celular. Respeita "reduzir movimento" do sistema.
 */
export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef<number | null>(null);
  const n = slides.length;
  const go = useCallback((k: number) => setI(((k % n) + n) % n), [n]);

  useEffect(() => {
    if (n < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), INTERVAL);
    return () => clearInterval(t);
  }, [n, paused]);
  if (!n) return null;

  return (
    <section aria-roledescription="carrossel" aria-label="Destaques" className="relative overflow-hidden bg-tint"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (s == null) return; const dx = e.changedTouches[0].clientX - s; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); }}
      data-hero-carousel>
      <div className="flex transition-transform duration-700 ease-soft motion-reduce:transition-none" style={{ transform: `translateX(-${i * 100}%)` }}>
        {slides.map((s, k) => (
          <div key={s.id} className="w-full shrink-0" role="group" aria-roledescription="slide" aria-label={`${k + 1} de ${n}`} aria-hidden={k !== i} data-hero-slide={s.kind}>
            {s.kind === "banner" ? <Banner s={s} eager={k === 0} active={k === i} /> : <Product s={s} eager={k === 0} active={k === i} />}
          </div>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" onClick={() => go(i - 1)} aria-label="Anterior" className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow md:flex"><ChevronIcon className="rotate-180" /></button>
          <button type="button" onClick={() => go(i + 1)} aria-label="Próximo" className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow md:flex"><ChevronIcon /></button>
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
            {slides.map((s, k) => (
              <button key={s.id} type="button" onClick={() => go(k)} aria-label={`Ir para o destaque ${k + 1}`} aria-current={k === i}
                className={`h-2.5 rounded-full shadow ring-1 ring-black/10 transition-all ${k === i ? "w-7 bg-brand" : "w-2.5 bg-white/80 hover:bg-white"}`} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Banner({ s, eager, active }: { s: BannerSlide; eager: boolean; active: boolean }) {
  const img = (
    <picture>
      {s.mobileImageUrl && <source media="(max-width: 767px)" srcSet={s.mobileImageUrl} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.imageUrl} alt={s.alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"}
        className={`block w-full object-cover ${s.mobileImageUrl ? "aspect-[9/11] md:aspect-[3/1]" : "aspect-[3/1]"}`} />
    </picture>
  );
  return s.href ? <Link href={s.href} tabIndex={active ? 0 : -1} className="block">{img}</Link> : img;
}

function Product({ s, eager, active }: { s: ProductSlide; eager: boolean; active: boolean }) {
  return (
    <div className="bg-ink text-canvas">
      <div className="container grid items-center gap-6 py-8 md:min-h-[460px] md:grid-cols-[1fr_1.1fr] md:gap-12 md:py-12">
        <div className="order-2 md:order-1">
          <p className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-label text-brand"><span className="h-0.5 w-8 bg-brand" aria-hidden />{s.category}</p>
          <h2 className="text-[1.9rem] font-semibold leading-tight md:text-5xl">{s.name}</h2>
          {s.priceCents != null && <p className="mt-4 text-lg text-canvas/80">por <strong className="text-3xl font-semibold text-canvas md:text-4xl">{formatBRL(s.priceCents)}</strong></p>}
          {s.volumeNote && <p className="mt-2 inline-flex rounded-full bg-brand px-3 py-1 text-xs font-semibold text-brand-ink">Mais barato com 3+ itens no carrinho</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/produtos/${s.slug}`} tabIndex={active ? 0 : -1} className="inline-flex h-12 items-center gap-2 rounded bg-brand px-6 text-sm font-semibold text-brand-ink hover:opacity-90">Ver produto <ArrowIcon width={18} /></Link>
            <Link href={`/categorias/${s.categorySlug}`} tabIndex={active ? 0 : -1} className="inline-flex h-12 items-center rounded border border-canvas/40 px-6 text-sm hover:bg-canvas/10">Ver {s.category.toLowerCase()}</Link>
          </div>
        </div>
        <div className="relative order-1 aspect-[4/3] overflow-hidden rounded-lg bg-white md:order-2">
          <Image src={s.imageUrl} alt={s.imageAlt} fill sizes="(min-width:768px) 50vw, 100vw" priority={eager} className="object-contain p-4" />
        </div>
      </div>
    </div>
  );
}
