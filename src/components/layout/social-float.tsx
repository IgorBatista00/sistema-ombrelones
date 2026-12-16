import { CameraIcon, WhatsIcon } from "@/components/ui/icons";

/** Botões flutuantes (todas as páginas da loja): WhatsApp e Instagram, quando cadastrados em Configurações. */
export function SocialFloat({ whatsappHref, instagram }: { whatsappHref: string | null; instagram: string | null }) {
  if (!whatsappHref && !instagram) return null;
  const btn = "flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg ring-1 ring-black/5 transition-transform hover:scale-105 md:h-14 md:w-14";
  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-center gap-3 pb-[env(safe-area-inset-bottom)] print:hidden md:bottom-6 md:right-6" data-social-float>
      {instagram && (
        <a href={instagram} target="_blank" rel="noopener" aria-label="Instagram da Ombrelar" className={`${btn} bg-gradient-to-br from-[#7c3aed] via-[#db2777] to-[#f59e0b]`} data-float="instagram">
          <CameraIcon width={24} height={24} strokeWidth={1.8} />
        </a>
      )}
      {whatsappHref && (
        <a href={whatsappHref} target="_blank" rel="noopener" aria-label="Falar no WhatsApp" className={`${btn} bg-[#1f9d55]`} data-float="whatsapp">
          <WhatsIcon width={28} height={28} strokeWidth={1.8} />
        </a>
      )}
    </div>
  );
}
