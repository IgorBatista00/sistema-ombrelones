"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { formatBRL } from "@/lib/money";
import { saveSalesTableAction } from "@/modules/admin/lojista-actions";

type Row = { variantId: string; code: string; sku: string; name: string; variant: string | null; category: string; image: string | null; description: string | null; sitePriceCents: number | null; priceCents: number | null; ipiPct: number };
type U = { id: string; name: string; level: string | null; tableId: string | null };
type Props = { table: { id: string; name: string; notes: string } | null; rows: Row[]; categories: string[]; users: U[]; otherTables: Record<string, string>; readOnly?: boolean; backHref?: string };

const toInput = (c: number | null) => (c == null ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const parseMoney = (s: string) => { const t = s.replace(/[R$\s]/g, ""); if (!t) return null; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN; };
const parsePct = (s: string) => { const n = Number(String(s).replace(",", ".")); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : NaN; };
const total = (c: number, ipi: number) => c + Math.round((c * ipi) / 100);

export function SalesTableEditor({ table, rows: allRows, categories, users, otherTables, readOnly = false, backHref = "/admin/lojista-tabela" }: Props) {
  const rows = readOnly ? allRows.filter((r) => r.priceCents != null) : allRows;
  const router = useRouter();
  const [name, setName] = useState(table?.name ?? "");
  const [notes, setNotes] = useState(table?.notes ?? "");
  const [price, setPrice] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.variantId, toInput(r.priceCents)])));
  const [ipi, setIpi] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.variantId, String(r.ipiPct).replace(".", ",")])));
  const [sel, setSel] = useState<Set<string>>(() => new Set(users.filter((u) => table && u.tableId === table.id).map((u) => u.id)));
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [onlyFilled, setOnlyFilled] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const view = useMemo(() => rows.filter((r) => (!cat || r.category === cat) && (!onlyFilled || price[r.variantId]?.trim()) && (!q.trim() || norm(`${r.code} ${r.sku} ${r.name} ${r.variant ?? ""}`).includes(norm(q.trim())))), [rows, cat, onlyFilled, q, price]);
  const filled = rows.filter((r) => price[r.variantId]?.trim());
  const invalid = filled.filter((r) => Number.isNaN(parseMoney(price[r.variantId])) || Number.isNaN(parsePct(ipi[r.variantId] || "0")));
  const fillSite = () => { setPrice((p) => { const n = { ...p }; for (const r of view) if (!n[r.variantId]?.trim() && r.sitePriceCents != null) n[r.variantId] = toInput(r.sitePriceCents); return n; }); setMsg({ ok: true, text: "Valores vazios dos itens filtrados preenchidos com o preço do site. Confira e salve." }); };
  const clearView = () => setPrice((p) => { const n = { ...p }; for (const r of view) n[r.variantId] = ""; return n; });

  const save = () => start(async () => {
    setMsg(null);
    if (invalid.length) { setMsg({ ok: false, text: `Confira o valor ou o IPI de: ${invalid.slice(0, 3).map((r) => r.name).join(", ")}${invalid.length > 3 ? "…" : ""}` }); return; }
    const items = filled.map((r) => ({ variantId: r.variantId, priceCents: parseMoney(price[r.variantId])!, ipiPct: parsePct(ipi[r.variantId] || "0") }));
    const r = await saveSalesTableAction({ id: table?.id ?? null, name, notes, items, userIds: [...sel] });
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    router.push("/admin/lojista-tabela?salva=1"); router.refresh();
  });

  return (
    <div className={readOnly ? "" : "pb-24"}>
      {readOnly ? (
        <section className="card flex flex-wrap items-center gap-x-8 gap-y-2 p-5" data-table-readonly>
          <div><p className="label">Tabela</p><p className="text-lg font-medium">{table?.name}</p>{table?.notes && <p className="text-xs text-muted">{table.notes}</p>}</div>
          <div><p className="label">Usada por</p><p className="text-sm">{users.filter((u) => u.tableId === table?.id).map((u) => u.name).join(", ") || "—"}</p></div>
          <p className="ml-auto max-w-md text-xs text-muted">Somente leitura: só o Adm altera os valores. No orçamento, quem usa a tabela orça só estes produtos, pelo total para o cliente (venda + IPI).</p>
        </section>
      ) : <>
      <section className="card grid gap-5 p-5 lg:grid-cols-[1fr_1fr]">
        <div className="grid gap-3">
          <label className="text-xs text-muted">Nome da tabela *<input className="mt-1 h-10 w-full rounded border border-line px-3 text-sm text-ink" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Tabela David – lojistas MG" data-table-name /></label>
          <label className="text-xs text-muted">Observação interna<input className="mt-1 h-10 w-full rounded border border-line px-3 text-sm text-ink" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} /></label>
        </div>
        <fieldset>
          <legend className="text-xs text-muted">Usuários que usam esta tabela nos orçamentos</legend>
          {users.length ? (
            <div className="mt-1 grid gap-1 sm:grid-cols-2">{users.map((u) => (
              <label key={u.id} className="flex items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-ink/[0.03]">
                <input type="checkbox" className="mt-0.5" checked={sel.has(u.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(u.id)) n.delete(u.id); else n.add(u.id); return n; })} data-table-user={u.name} />
                <span>{u.name}{u.tableId && u.tableId !== table?.id && <span className="block text-xs text-warning">Hoje usa “{otherTables[u.tableId] ?? "outra tabela"}”: ao salvar, passa para esta</span>}</span>
              </label>))}</div>
          ) : <p className="mt-1 text-sm text-muted">Nenhum usuário (fora o Adm) cadastrado.</p>}
          <p className="mt-2 text-xs text-muted">Cada usuário tem uma tabela só. Quem usa a tabela só orça os produtos com valor nela, pelo valor para o cliente (venda + IPI), sem poder alterar (o desconto unitário continua liberado).</p>
        </fieldset>
      </section>
      </>}

      <section className="card mt-4 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-56 flex-1 text-xs text-muted">Buscar<input className="mt-1 h-10 w-full rounded border border-line px-3 text-sm text-ink" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, SKU ou nome" /></label>
        <label className="text-xs text-muted">Categoria<select className="mt-1 h-10 rounded border border-line px-3 text-sm text-ink" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        {!readOnly && <>
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={onlyFilled} onChange={(e) => setOnlyFilled(e.target.checked)} /> Só com valor</label>
        <button type="button" className="h-10 rounded border border-ink/60 px-3 text-sm hover:bg-ink/5" onClick={fillSite} data-fill-site>Preencher vazios com o preço do site</button>
        <button type="button" className="h-10 rounded px-3 text-sm text-muted hover:bg-ink/5" onClick={clearView}>Limpar valores dos filtrados</button>
        </>}
      </section>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Foto", "Produto", ...(readOnly ? [] : ["Preço do site"]), "Valor de venda (R$)", "IPI (%)", "Total p/ cliente"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{view.map((r) => {
            const c = parseMoney(price[r.variantId] ?? ""), ip = parsePct(ipi[r.variantId] || "0");
            const bad = c !== null && (Number.isNaN(c) || Number.isNaN(ip));
            return (
              <tr key={r.variantId} className={`align-top ${c ? "" : "text-muted"}`} data-table-row={r.sku}>
                <td className="px-3 py-3" data-label=""><div className="h-14 w-14 overflow-hidden rounded bg-tint">{r.image ? <img src={r.image} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full place-items-center text-[10px] text-muted">sem foto</span>}</div></td>
                <td className="max-w-[420px] px-3 py-3" data-label="">
                  <p className="text-ink"><span className="font-medium">{r.name}</span>{r.variant && <span> · {r.variant}</span>}</p>
                  <p className="text-xs text-muted">{r.code || "—"} · {r.sku} · {r.category}</p>
                  {r.description && <p className="mt-1 line-clamp-2 text-xs text-muted" title={r.description}>{r.description}</p>}
                </td>
                {!readOnly && <td className="whitespace-nowrap px-3 py-3" data-label="Preço do site">{r.sitePriceCents != null ? formatBRL(r.sitePriceCents) : "—"}</td>}
                <td className="px-3 py-3" data-label="Valor de venda">{readOnly ? <span className="tabular-nums">{c ? formatBRL(c) : "—"}</span> : <input className={`h-10 w-32 rounded border px-2 text-right tabular-nums text-ink ${bad && Number.isNaN(c) ? "border-danger" : "border-line"}`} inputMode="decimal" placeholder="—" value={price[r.variantId] ?? ""} onChange={(e) => setPrice((p) => ({ ...p, [r.variantId]: e.target.value }))} aria-label={`Valor de venda de ${r.name}`} data-table-price />}</td>
                <td className="px-3 py-3" data-label="IPI (%)">{readOnly ? <span className="tabular-nums">{String(ip).replace(".", ",")}%</span> : <input className={`h-10 w-20 rounded border px-2 text-right tabular-nums text-ink ${bad && Number.isNaN(ip) ? "border-danger" : "border-line"}`} inputMode="decimal" value={ipi[r.variantId] ?? "0"} onChange={(e) => setIpi((p) => ({ ...p, [r.variantId]: e.target.value }))} aria-label={`IPI de ${r.name}`} />}</td>
                <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums text-ink" data-label="Total p/ cliente">{c && !Number.isNaN(c) && !Number.isNaN(ip) ? formatBRL(total(c, ip)) : "—"}</td>
              </tr>
            );
          })}</tbody>
        </table>
        {view.length === 0 && <p className="p-8 text-center text-sm text-muted">Nenhum produto com esses filtros.</p>}
      </div>

      {readOnly ? <p className="mt-4 text-sm"><Link className="link" href={backHref}>‹ Voltar</Link></p> : <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur lg:left-[240px]">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <span className="text-sm">{filled.length} produto(s) com valor · {sel.size} usuário(s)</span>
          {msg && <span className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} role="status">{msg.text}</span>}
          <span className="ml-auto flex gap-2">
            <Link href="/admin/lojista-tabela" className="inline-flex h-10 items-center rounded px-4 text-sm hover:bg-ink/5">Cancelar</Link>
            <button type="button" className="h-10 rounded bg-accent px-5 text-sm text-accent-ink disabled:opacity-50" disabled={pending || name.trim().length < 2} onClick={save} data-table-save>{pending ? "Salvando…" : table ? "Salvar tabela" : "Criar tabela"}</button>
          </span>
        </div>
      </div>}
    </div>
  );
}
