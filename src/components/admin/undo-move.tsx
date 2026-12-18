"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { undoMovementAction } from "@/modules/admin/stock-actions";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";

type Move = { id: string; sku: string; delta: number; reason: string; when: string; purchase: boolean };

/** Botão "Desfazer" de uma linha do histórico, com confirmação na própria página. */
export function UndoMove({ m }: { m: Move }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const out = m.delta > 0;
  return (
    <>
      <button type="button" className="link whitespace-nowrap text-xs" onClick={() => { setError(null); setOpen(true); }} data-undo={m.id}>Desfazer</button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby={`undo-${m.id}`} onClick={(e) => e.target === e.currentTarget && !pending && setOpen(false)}>
          <div className="w-full max-w-md rounded bg-white p-6 text-left shadow-xl">
            <h2 id={`undo-${m.id}`} className="font-sans text-lg font-medium">Desfazer movimentação?</h2>
            <p className="mt-2 text-sm">{m.sku} · {m.reason} · {m.when}</p>
            <p className="mt-3 text-sm">
              {out ? <>Vamos <strong className="font-medium">retirar {m.delta} un.</strong> do estoque</> : <>Vamos <strong className="font-medium">devolver {-m.delta} un.</strong> ao estoque</>}
              {m.purchase ? ", voltar o custo médio de antes desta nota e tirar o produto da compra (a compra é excluída se ficar sem produtos)." : "."}
            </p>
            <p className="mt-2 text-xs text-muted">A movimentação original continua no histórico, marcada como desfeita, junto com o lançamento contrário.</p>
            {error && <div className="mt-3"><Notice tone="danger">{error}</Notice></div>}
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="ghost" className="h-10" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="button" className="h-10 px-5" disabled={pending} data-undo-confirm onClick={() => start(async () => {
                const r = await undoMovementAction(m.id);
                if (!r.ok) { setError(r.error); return; }
                setOpen(false); router.refresh();
              })}>{pending ? "Desfazendo…" : "Desfazer"}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
