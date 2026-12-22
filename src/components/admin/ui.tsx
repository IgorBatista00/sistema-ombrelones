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

/** Ícone "i": ao passar o mouse (ou tocar, no celular) mostra como o número é calculado. */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span className="group shrink-0" data-info>
      <span tabIndex={0} role="button" aria-label={`Como é calculado: ${title}`} className="grid h-5 w-5 cursor-help place-items-center rounded-full border border-line font-serif text-[11px] font-semibold italic text-muted outline-none hover:border-ink hover:text-ink focus:border-ink focus:text-ink">i</span>
      <span role="tooltip" className="pointer-events-none invisible fixed inset-x-4 bottom-4 z-50 block sm:absolute sm:inset-x-3 sm:bottom-auto sm:top-11 sm:z-20 rounded border border-line bg-white p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-ink opacity-0 shadow-lg group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 sm:left-auto sm:right-3 sm:w-80">
        <span className="mb-1 block font-medium">Como é calculado</span>{children}
      </span>
    </span>
  );
}
