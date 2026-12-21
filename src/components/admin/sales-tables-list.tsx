"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteSalesTableAction } from "@/modules/admin/lojista-actions";

type T = { id: string; name: string; notes: string | null; items: number; updatedAt: string; users: string[] };

/** Tabelas de venda salvas (cada usuário marcado orça só pelos valores da sua tabela). */
export function SalesTablesList({ tables, manage = true }: { tables: T[]; manage?: boolean }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!tables.length) return <p className="mb-6 rounded-lg border border-dashed border-line p-4 text-sm text-muted">Nenhuma tabela de venda salva. Use “Nova tabela” para criar uma tabela com o valor de cada produto e escolher quem vai usá-la nos orçamentos.</p>;
  return (
    <section className="mb-6" aria-labelledby="sales-tables" data-sales-tables>
      <h2 id="sales-tables" className="label mb-2">Tabelas de venda salvas</h2>
      <ul className="card divide-y divide-line">{tables.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4" data-sales-table={t.name}>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t.name}</p>
            <p className="text-xs text-muted">{t.items} produto(s) · atualizada em {new Date(t.updatedAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}{t.notes ? ` · ${t.notes}` : ""}</p>
          </div>
          <p className="text-sm">{t.users.length ? `Usuários: ${t.users.join(", ")}` : <span className="text-warning">Nenhum usuário usando</span>}</p>
          <span className="flex items-center gap-3 text-sm">
            <Link href={`/admin/lojista-tabela/tabelas/${t.id}`} className="inline-flex h-9 items-center rounded border border-line px-4 hover:bg-ink/5">{manage ? "Editar" : "Ver"}</Link>
            {!manage ? null : confirm === t.id ? <>
              <span className="text-danger">Excluir? {t.users.length ? "Os usuários voltam ao preço normal." : ""}</span>
              <button className="text-danger underline" disabled={pending} onClick={() => start(async () => { const r = await deleteSalesTableAction(t.id); if (!r.ok) setErr(r.error); setConfirm(null); router.refresh(); })}>Sim</button>
              <button className="underline" onClick={() => setConfirm(null)}>Não</button>
            </> : <button className="text-muted hover:text-danger" onClick={() => setConfirm(t.id)}>Excluir</button>}
          </span>
        </li>))}</ul>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </section>
  );
}
