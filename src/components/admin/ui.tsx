import type { ReactNode } from "react";
export function PageHead({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-sans text-2xl font-medium">{title}</h1>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}</div>
      {action}
    </div>
  );
}
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-normal">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty && <p className="p-8 text-center text-sm text-muted">Nenhum registro.</p>}
    </div>
  );
}
export const Td = ({ children, className = "" }: { children: ReactNode; className?: string }) => <td className={`whitespace-nowrap px-4 py-3 ${className}`}>{children}</td>;
export function Stat({ label, value, hint, info }: { label: string; value: ReactNode; hint?: string; info?: ReactNode }) {
  return (
    <div className="card relative p-5">
      <div className="flex items-start justify-between gap-2"><p className="label">{label}</p>{info && <InfoTip title={label}>{info}</InfoTip>}</div>
      <p className="mt-3 text-2xl">{value}</p>{hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Botão "?" que abre a explicação de como o número é calculado (sem JavaScript: <details>). */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group shrink-0 [&_summary::-webkit-details-marker]:hidden" data-info>
      <summary className="grid h-6 w-6 cursor-pointer list-none place-items-center rounded-full border border-line text-xs font-medium text-muted hover:border-ink hover:text-ink group-open:border-ink group-open:bg-ink group-open:text-white" aria-label={`Como é calculado: ${title}`} title="Como é calculado">?</summary>
      <div className="absolute inset-x-3 top-12 z-20 rounded border border-line bg-white p-3 text-left text-xs leading-relaxed text-ink shadow-lg sm:inset-x-auto sm:right-3 sm:w-80">
        <p className="mb-1 font-medium">Como é calculado</p>{children}
      </div>
    </details>
  );
}
