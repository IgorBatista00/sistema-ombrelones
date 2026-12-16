"use client";
export function PrintButton({ label = "Imprimir / salvar PDF" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center rounded bg-ink px-5 text-sm text-canvas print:hidden">{label}</button>;
}
