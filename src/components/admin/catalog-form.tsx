"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";

type Props = { isAdm: boolean; ownTable: string | null; tables: { id: string; name: string }[]; categories: { slug: string; name: string; count: number }[] };

/** Formulário do "Gerar catálogo": público, preços e categorias; baixa o PDF montado pelo sistema. */
export function CatalogForm({ isAdm, ownTable, tables, categories }: Props) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  async function generate(form: HTMLFormElement, view: boolean) {
    setBusy(true); setError(null);
    const fd = new FormData(form), q = new URLSearchParams();
    for (const [k, v] of fd.entries()) if (typeof v === "string" && v) q.append(k, v);
    try {
      const res = await fetch(`/api/admin/catalogo/pdf?${q}`);
      if (!res.ok) { setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Não foi possível gerar o catálogo."); return; }
      const blob = await res.blob(), url = URL.createObjectURL(blob);
      if (view) window.open(url, "_blank", "noopener");
      else { const a = document.createElement("a"); a.href = url; a.download = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "catalogo.pdf"; a.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } finally { setBusy(false); }
  }
  return (
    <form className="grid max-w-2xl gap-5" data-catalog-form onSubmit={(e) => { e.preventDefault(); void generate(e.currentTarget, false); }}>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Para quem é o catálogo</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="publico" value="lojas" defaultChecked /> Lojas e revendas</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="publico" value="consumidor" /> Consumidor final</label>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Preços</legend>
        {isAdm ? (
          <>
            <label className="flex flex-wrap items-center gap-2 text-sm"><input type="radio" name="precos" value="tabela" defaultChecked={tables.length > 0} disabled={!tables.length} /> Tabela de venda
              <select name="tabela" className="h-9 rounded border border-line bg-white px-2" disabled={!tables.length} data-catalog-table>
                {tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="precos" value="site" /> Preço do site</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="precos" value="sem" defaultChecked={!tables.length} /> Sem preços (&quot;consulte condições&quot;)</label>
          </>
        ) : (
          <>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="precos" value="tabela" defaultChecked={!!ownTable} disabled={!ownTable} /> Minha tabela de venda{ownTable ? ` (${ownTable})` : " (nenhuma cadastrada para você)"}</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="precos" value="sem" defaultChecked={!ownTable} /> Sem preços (&quot;consulte condições&quot;)</label>
          </>
        )}
        <p className="text-xs text-muted">Com tabela de venda, entram só os produtos que têm valor nela (total com IPI).</p>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Categorias <span className="font-normal text-muted">(nenhuma marcada = todas)</span></legend>
        {categories.map((c) => <label key={c.slug} className="flex items-center gap-2 text-sm"><input type="checkbox" name="cat" value={c.slug} /> {c.name} <span className="text-muted">· {c.count}</span></label>)}
      </fieldset>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} data-catalog-download>{busy ? "Gerando..." : "Baixar catálogo (PDF)"}</Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={(e) => void generate(e.currentTarget.form!, true)} data-catalog-view>Ver antes</Button>
      </div>
    </form>
  );
}
