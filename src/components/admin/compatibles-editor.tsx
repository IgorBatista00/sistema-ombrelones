"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

export interface CompatOption { id: string; name: string; sku: string | null; category: string }

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Categorias que costumam ter itens compatíveis — só para ordenar a busca, nunca para escolher sozinho. */
const ACCESSORY = /base|capa|acessori|suporte|peso/;

export function CompatiblesEditor({ productId, options, initial, usedIn }: { productId: string; options: CompatOption[]; initial: string[]; usedIn: CompatOption[] }) {
  const [selected, setSelected] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const [saved, setSaved] = useState<string[]>(initial);
  const dirty = selected.join() !== saved.join();

  const results = useMemo(() => {
    const t = norm(q.trim());
    const pool = options.filter((o) => o.id !== productId && !selected.includes(o.id));
    const hit = t ? pool.filter((o) => norm(`${o.name} ${o.sku ?? ""} ${o.category}`).includes(t)) : pool.filter((o) => ACCESSORY.test(norm(o.category)));
    return hit.slice(0, 40);
  }, [q, options, selected, productId]);

  const move = (i: number, d: -1 | 1) => setSelected((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const save = () => start(async () => {
    const r = await api(`/api/admin/products/${productId}/compativeis`, { method: "PUT", body: { ids: selected } });
    if (r.ok) setSaved(selected);
    setMsg(r.ok ? { ok: true, text: "Itens compatíveis salvos. Já aparecem na loja." } : { ok: false, text: r.error.message });
  });

  return (
    <section className="card mt-8 p-6" data-compat-editor>
      <h2 className="label mb-1">Itens compatíveis (base, capa, acessórios)</h2>
      <p className="mb-5 text-sm text-muted">Aparecem na página deste produto como “Complete seu pedido”, com botão para adicionar ao carrinho, e no carrinho do cliente. O vínculo vale nos dois sentidos: a base também mostra este produto. Escolha só o que você confirmou que serve.</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">Escolhidos ({selected.length})</p>
          {selected.length === 0 ? <p className="text-sm text-muted">Nenhum ainda. Busque ao lado e clique em “Adicionar”.</p> : (
            <ol className="divide-y divide-line rounded-md border border-line">
              {selected.map((id, i) => { const o = byId.get(id); return (
                <li key={id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="w-5 text-muted">{i + 1}.</span>
                  <span className="min-w-0 flex-1"><span className="block truncate">{o?.name ?? "Produto removido"}</span><span className="text-xs text-muted">{o?.category}{o?.sku ? ` · ${o.sku}` : ""}</span></span>
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="px-1 text-muted disabled:opacity-30" aria-label="Subir">↑</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === selected.length - 1} className="px-1 text-muted disabled:opacity-30" aria-label="Descer">↓</button>
                  <button type="button" onClick={() => setSelected((s) => s.filter((x) => x !== id))} className="px-1 text-danger" aria-label="Remover">✕</button>
                </li>
              ); })}
            </ol>
          )}
          <div className="mt-4 flex items-center gap-3">
            <Button type="button" onClick={save} disabled={pending || !dirty}>{pending ? "Salvando…" : "Salvar compatíveis"}</Button>
            {dirty && <span className="text-xs text-warning">Alterações não salvas</span>}
          </div>
          {msg && <div className="mt-3"><Notice tone={msg.ok ? "success" : "danger"}>{msg.text}</Notice></div>}
          {usedIn.length > 0 && (
            <p className="mt-5 text-xs text-muted">Este produto também já aparece como compatível em: {usedIn.map((o, i) => <span key={o.id}>{i > 0 && ", "}<Link href={`/admin/produtos/${o.id}`} className="link">{o.name}</Link></span>)}.</p>
          )}
        </div>

        <div>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, SKU ou categoria (ex.: base, capa 2,70)" aria-label="Buscar produto compatível" className="h-10" />
          <p className="mt-2 text-xs text-muted">{q.trim() ? `${results.length} encontrado(s)` : "Sugestões das categorias de bases, capas e acessórios — confira antes de adicionar."}</p>
          <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto rounded-md border border-line">
            {results.length === 0 && <li className="px-3 py-3 text-sm text-muted">Nada por aqui. Tente outra busca.</li>}
            {results.map((o) => (
              <li key={o.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1"><span className="block truncate">{o.name}</span><span className="text-xs text-muted">{o.category}{o.sku ? ` · ${o.sku}` : ""}</span></span>
                <button type="button" onClick={() => setSelected((s) => [...s, o.id])} className="shrink-0 rounded border border-line px-2 py-1 text-xs hover:border-ink" data-compat-pick>Adicionar</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
