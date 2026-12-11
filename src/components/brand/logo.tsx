// Marca Ombrelar (manual de identidade visual): símbolo "raios de sol / lar" + nome, vetorizados do manual.
// Arquivos em /public/marca (estáticos, em cache):
//  - logo-ombrelar.svg           nome azul-marinho, para fundo claro
//  - logo-ombrelar-negativo.svg  nome off-white, para fundo azul-marinho
//  - simbolo-ombrelar.svg        só o símbolo, laranja
/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/cn";

/** Logo horizontal. tone="light" para fundo claro; "dark" para fundo azul-marinho. */
export function Logo({ className, tone = "light", alt = "Ombrelar" }: { className?: string; tone?: "light" | "dark"; alt?: string }) {
  return <img src={tone === "dark" ? "/marca/logo-ombrelar-negativo.svg" : "/marca/logo-ombrelar.svg"} alt={alt} width={836} height={127} className={cn("h-8 w-auto", className)} />;
}

/** Só o símbolo (raios de sol), decorativo por padrão. */
export function BrandSymbol({ className, alt = "" }: { className?: string; alt?: string }) {
  return <img src="/marca/simbolo-ombrelar.svg" alt={alt} aria-hidden={alt ? undefined : true} width={215} height={127} className={cn("h-8 w-auto", className)} />;
}
