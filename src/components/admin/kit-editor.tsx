"use client";
/* eslint-disable @next/next/no-img-element */
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveKitItemsAction } from "@/modules/admin/kit-actions";
import { formatBRL } from "@/lib/money";
import { Notice } from "@/components/ui/misc";

export type KitOption = { variantId: string; label: string; image: string | null; costCents: number | null; priceCents: number | null; available: number | null };
const MAX = 6;

/** Conjunto (kit): os itens que compõem este produto. Estoque, custo e baixa passam a vir dos itens. */
export function KitEditor({ productId, options, initial }: { productId: string; options: KitOption[]; initial: { variantId: string; quantity: number }[] }) {
  const [items, setItems] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const byId = useMemo(() => new Map(options.map((o) => [o.variantId, o])), [options]);
  const dirty = JSON.stringify(items) !== saved;
  const chosen = items.filter((i) => i.variantId);
  const cost = chosen.length && chosen.every((i) => byId.get(i.variantId)?.costCents != null) ? chosen.reduce((a, i) => a + byId.get(i.variantId)!.costCents! * i.quantity, 0) : null;
  const separate = chosen.length && chosen.every((i) => byId.get(i.variantId)?.priceCents != null) ? chosen.reduce((a, i) => a + byId.get(i.variantId)!.priceCents! * i.quantity, 0) : null;
  const avail = chosen.length ? Math.min(...chosen.map((i) => { const a = byId.get(i.variantId)?.available; return a == null ? Infinity : Math.floor(a / i.quantity); })) : null;
  const set = (n: number, patch: Partial<{ variantId: string; quantity: number }>) => setItems((xs) => xs.map((x, j) => (j === n ? { ...x, ...patch } : x)));
  const save = () => start(async () => {
    setMsg(null);
    const r = await saveKitItemsAction(productId, chosen);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setSaved(JSON.stringify(items)); router.refresh();
    setMsg({ ok: true, text: r.data.count ? `Conjunto salvo: ${r.data.count} item(ns). O estoque deste produto passa a ser calculado pelos itens e a venda baixa o estoque de cada um.` : "Este produto deixou de ser um conjunto." });
  });
  const isKit = initial.length > 0;

  return (
    <section className="card mt-8 p-6" data-kit-editor>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="label mb-1">Conjunto (kit)</h2>
          <p className="max-w-3xl text-sm text-muted">Para vender vários produtos juntos (ex.: ombrelone + base, ou + capa). Escolha os itens: o estoque do conjunto é o do item que acabar primeiro, o custo é a soma dos itens e cada venda baixa o estoque de cada item. Deixe vazio para um produto comum.</p>
        </div>
        {isKit && <span className="rounded bg-brand/10 px-2 py-1 text-xs font-medium text-[#9a3d0f]">Este produto é um conjunto</span>}
      </div>
      <ul className="mt-4 space-y-2">
        {items.map((it, n) => { const o = byId.get(it.variantId); return (
          <li key={n} className="flex flex-wrap items-center gap-2" data-kit-row={n}>
            <span className="block h-10 w-10 shrink-0 overflow-hidden rounded border border-line bg-white">{o?.image && <img src={o.image} alt="" className="h-full w-full object-contain" />}</span>
            <select className="h-10 min-w-0 flex-1 basis-60 rounded border border-line bg-surface px-2 text-sm" value={it.variantId} onChange={(e) => set(n, { variantId: e.target.value })} aria-label={`Item ${n + 1} do conjunto`}>
              <option value="">Escolha o produto…</option>
              {options.filter((x) => x.variantId === it.variantId || !items.some((y) => y.variantId === x.variantId)).map((x) => <option key={x.variantId} value={x.variantId}>{x.label}</option>)}
            </select>
            <label className="flex items-center gap-1 text-xs text-muted">Qtd<input className="h-10 w-16 rounded border border-line px-2 text-center text-sm text-ink" inputMode="numeric" value={it.quantity} onChange={(e) => set(n, { quantity: Math.min(99, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) })} aria-label={`Quantidade do item ${n + 1}`} /></label>
            <span className="w-40 text-right text-xs text-muted">{o ? <>custo {o.costCents == null ? "—" : formatBRL(o.costCents)}<br />{o.available == null ? "sob encomenda" : `${o.available} em estoque`}</> : ""}</span>
            <button type="button" className="h-10 px-2 text-danger" aria-label={`Remover item ${n + 1}`} onClick={() => setItems((xs) => xs.filter((_, j) => j !== n))}>×</button>
          </li>); })}
      </ul>
      {items.length < MAX && <button type="button" className="link mt-3 text-sm" onClick={() => setItems((xs) => [...xs, { variantId: "", quantity: 1 }])} data-kit-add>+ Adicionar item ao conjunto</button>}
      {chosen.length > 0 && (
        <div className="mt-4 grid gap-3 rounded bg-ink/[0.03] p-3 text-sm sm:grid-cols-3">
          <p><span className="text-muted">Custo do conjunto: </span><b>{cost == null ? "falta custo em algum item" : formatBRL(cost)}</b></p>
          <p><span className="text-muted">Itens separados no site: </span><b>{separate == null ? "algum item sem preço" : formatBRL(separate)}</b></p>
          <p><span className="text-muted">Conjuntos disponíveis agora: </span><b>{avail == null || avail === Infinity ? "sob encomenda" : avail}</b></p>
        </div>
      )}
      {msg && <div className="mt-3"><Notice tone={msg.ok ? "success" : "danger"}>{msg.text}</Notice></div>}
      <div className="mt-4 flex items-center justify-end gap-3">
        {dirty && <span className="text-xs text-warning">Alterações não salvas</span>}
        <button type="button" className="h-10 rounded bg-accent px-5 text-sm text-accent-ink disabled:opacity-50" disabled={!dirty || pending} onClick={save} data-kit-save>{pending ? "Salvando…" : "Salvar conjunto"}</button>
      </div>
    </section>
  );
}
