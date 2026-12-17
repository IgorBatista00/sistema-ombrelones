/** "Continuar com o Google" — leva ao login do Google e volta para `next`. Só aparece quando configurado. */
export function GoogleButton({ next, label = "Continuar com o Google" }: { next?: string | null; label?: string }) {
  const href = `/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <>
      <a href={href} className="flex h-12 w-full items-center justify-center gap-3 rounded border border-line bg-surface text-sm font-medium transition-colors hover:border-ink" data-google-login>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="8.5" /><path d="M12 12h8" /></svg>
        {label}
      </a>
      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-label text-muted"><span className="h-px flex-1 bg-line" />ou com e-mail<span className="h-px flex-1 bg-line" /></div>
    </>
  );
}
