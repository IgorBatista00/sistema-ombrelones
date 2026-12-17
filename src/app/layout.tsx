import type { Metadata, Viewport } from "next";
import "./globals.css";
import localFont from "next/font/local";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { appUrl } from "@/lib/app-url";
import { SearchableSelects } from "@/components/ui/searchable-selects";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return {
    metadataBase: new URL(appUrl()),
    title: { default: `${s.brandName} · Soluções em sombreamento`, template: `%s · ${s.brandName}` },
    description: "Especialistas em soluções de sombreamento: ombrelones centrais e laterais, modelos com LED, guarda-sóis, bases e acessórios importados.",
    openGraph: { type: "website", locale: "pt_BR", siteName: s.brandName },
    appleWebApp: { capable: true, title: s.brandName, statusBarStyle: "default" },
  };
}
export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

// Mona Sans (tipografia da marca, licença OFL), servida pelo próprio site
const mona = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wght-normal.woff2", weight: "200 900", style: "normal" }],
  variable: "--font-mona", display: "swap",
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={mona.variable}>
      <body className="flex min-h-dvh flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">Pular para o conteúdo</a>
        {children}
        <SearchableSelects />
      </body>
    </html>
  );
}
