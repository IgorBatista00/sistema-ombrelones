"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { createAccountAction, deleteAccountAction, setAccountActiveAction, setBalanceAction, updateAccountAction } from "@/modules/admin/cash-actions";
import { ACCOUNT_KINDS, parseMoney } from "@/modules/finance/cash-rules";
import { formatBRL } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

export type Account = { id: string; name: string; bank: string | null; agency: string | null; accountNumber: string | null; kind: string; balanceCents: number; notes: string | null; active: boolean };
const centsToInput = (c: number) => (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Dialog({ title, sub, onClose, onSubmit, pending, error, submit, children }: { title: string; sub?: string; onClose: () => void; onSubmit: (e: FormEvent<HTMLFormElement>) => void; pending: boolean; error: string | null; submit: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && !pending && onClose()}>
      <form className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded bg-white p-6 text-left shadow-xl" onSubmit={onSubmit}>
        <h2 className="font-sans text-lg font-medium">{title}</h2>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
        <div className="mt-4">{children}</div>
        {error && <div className="mt-3"><Notice tone="danger">{error}</Notice></div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" className="h-10" disabled={pending} onClick={onClose}>Cancelar</Button>
          <Button type="submit" className="h-10 px-5" disabled={pending}>{pending ? "Salvando…" : submit}</Button>
        </div>
      </form>
    </div>
  );
}

function useSubmit(onDone: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { setError(null); const r = await fn(); if (!r.ok) { setError(r.error ?? "Erro."); return; } onDone(); router.refresh(); });
  return { pending, error, go };
}

/** Formulário da conta (nova ou edição). */
export function AccountButton({ account }: { account?: Account }) {
  const [open, setOpen] = useState(false);
  const { pending, error, go } = useSubmit(() => setOpen(false));
  const [balance, setBal] = useState("");
  const preview = parseMoney(balance);
  return (
    <>
      {account ? <button type="button" className="link text-xs" onClick={() => setOpen(true)}>Editar</button> : <Button className="h-10 px-5" onClick={() => setOpen(true)} data-new-account>Nova conta</Button>}
      {open && (
        <Dialog title={account ? "Editar conta" : "Nova conta"} sub={account ? "Para mudar o valor, use “Atualizar saldo”." : "Cadastre a conta e o valor que há nela hoje."} onClose={() => setOpen(false)} pending={pending} error={error} submit={account ? "Salvar" : "Adicionar conta"}
          onSubmit={(e) => { e.preventDefault(); const p = Object.fromEntries(new FormData(e.currentTarget)); go(() => (account ? updateAccountAction(account.id, p) : createAccountAction(p))); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Nome da conta" htmlFor="ca-name" hint="Como você chama a conta: “Itaú PJ”, “Caixa da loja”…"><Input id="ca-name" name="name" className="h-10" defaultValue={account?.name} required autoFocus maxLength={60} /></Field></div>
            <Field label="Banco" htmlFor="ca-bank"><Input id="ca-bank" name="bank" className="h-10" defaultValue={account?.bank ?? ""} maxLength={60} /></Field>
            <Field label="Tipo" htmlFor="ca-kind"><Select id="ca-kind" name="kind" className="h-10" defaultValue={account?.kind ?? "corrente"}>{ACCOUNT_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="Agência" htmlFor="ca-ag"><Input id="ca-ag" name="agency" className="h-10" defaultValue={account?.agency ?? ""} maxLength={20} /></Field>
            <Field label="Conta" htmlFor="ca-num"><Input id="ca-num" name="accountNumber" className="h-10" defaultValue={account?.accountNumber ?? ""} maxLength={30} /></Field>
            {!account && <div className="sm:col-span-2"><Field label="Saldo atual (R$)" htmlFor="ca-bal" hint={Number.isFinite(preview) ? `Será registrado: ${formatBRL(preview)}` : "Ex.: 12.345,67 · use o sinal de menos para saldo negativo"}><Input id="ca-bal" name="balance" className="h-10" inputMode="decimal" placeholder="0,00" value={balance} onChange={(e) => setBal(e.target.value)} required /></Field></div>}
            <div className="sm:col-span-2"><Field label="Observação" htmlFor="ca-notes"><Input id="ca-notes" name="notes" className="h-10" defaultValue={account?.notes ?? ""} maxLength={300} /></Field></div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Informar o valor atual da conta. */
export function BalanceButton({ account }: { account: Account }) {
  const [open, setOpen] = useState(false);
  const { pending, error, go } = useSubmit(() => setOpen(false));
  const [v, setV] = useState("");
  const cents = parseMoney(v);
  const diff = Number.isFinite(cents) ? cents - account.balanceCents : null;
  return (
    <>
      <Button variant="ghost" className="h-8 whitespace-nowrap border border-ink/30 px-3 text-xs" onClick={() => { setV(centsToInput(account.balanceCents)); setOpen(true); }} data-balance={account.id}>Atualizar saldo</Button>
      {open && (
        <Dialog title="Atualizar saldo" sub={`${account.name} · saldo anterior ${formatBRL(account.balanceCents)}`} onClose={() => setOpen(false)} pending={pending} error={error} submit="Salvar saldo"
          onSubmit={(e) => { e.preventDefault(); go(() => setBalanceAction(account.id, { balance: v, note: new FormData(e.currentTarget).get("note") })); }}>
          <div className="grid gap-4">
            <Field label="Valor na conta agora (R$)" htmlFor="cb-v" hint="Ex.: 12.345,67 · use o sinal de menos para saldo negativo">
              <Input id="cb-v" className="h-10 text-lg tabular-nums" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.currentTarget.select()} required autoFocus />
            </Field>
            <p className="min-h-5 text-sm">{diff != null && diff !== 0 && <>Diferença: <span className={diff > 0 ? "text-success" : "text-danger"}>{diff > 0 ? "+" : "−"}{formatBRL(Math.abs(diff))}</span></>}</p>
            <Field label="Observação (opcional)" htmlFor="cb-n"><Input id="cb-n" name="note" className="h-10" maxLength={200} placeholder="ex.: conferido no extrato" /></Field>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function ArchiveButton({ account }: { account: Account }) {
  const { pending, error, go } = useSubmit(() => {});
  const [confirmDel, setConfirmDel] = useState(false);
  if (account.active) return <button type="button" className="link text-xs text-muted" disabled={pending} onClick={() => go(() => setAccountActiveAction(account.id, false))}>Arquivar</button>;
  return (
    <span className="flex flex-wrap items-center gap-3 text-xs">
      <button type="button" className="link" disabled={pending} onClick={() => go(() => setAccountActiveAction(account.id, true))}>Reativar</button>
      {confirmDel ? <><span className="text-danger">Excluir com o histórico?</span><button type="button" className="link text-danger" disabled={pending} onClick={() => go(() => deleteAccountAction(account.id))}>Sim, excluir</button><button type="button" className="link" onClick={() => setConfirmDel(false)}>Não</button></>
        : <button type="button" className="link text-muted" onClick={() => setConfirmDel(true)}>Excluir</button>}
      {error && <span className="text-danger">{error}</span>}
    </span>
  );
}
