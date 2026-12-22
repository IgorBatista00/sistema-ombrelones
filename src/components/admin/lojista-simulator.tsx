"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";
import { margin, priceForMargin, feesPct, kitIpi, withIpi, type Fees } from "@/modules/pricing/simulator-math";
import type { SimRow } from "@/modules/pricing/simulator";
import { saveKitsAction, setIpiAction } from "@/modules/admin/lojista-actions";
import { createKitProductAction } from "@/modules/admin/kit-actions";

type KitItem = { variantId: string; qty: number; ipiPct?: number | null };
export type KitData = { id: string; name: string; code: string; description: string; items: KitItem[]; priceCents: number | null };
const MAX_KIT_ITEMS = 3;
const newId = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const KEY = "ombrelar:lojista-tabela";
const brl = (c: number | null | undefined) => (c == null ? "—" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const num = (c: number) => (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseMoney = (s: string): number | null => {
  const t = s.replace(/[^\d,.-]/g, "").trim(); if (!t) return null;
  const v = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
};
const parsePct = (s: string) => { const v = Number(s.replace(",", ".").replace(/[^\d.-]/g, "")); return Number.isFinite(v) ? v : 0; };
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

type State = { taxPct: string; others: { name: string; pct: string }[]; target: string; costSource: "medio" | "cadastro"; prices: Record<string, number>; costs: Record<string, number> };
const INITIAL: State = { taxPct: "", others: [{ name: "Cartão / maquininha", pct: "" }, { name: "Comissão", pct: "" }], target: "30", costSource: "medio", prices: {}, costs: {} };

/** Campo de dinheiro: edita como texto e só grava ao sair do campo (Enter também). */
function MoneyInput({ cents, onCommit, label, placeholder }: { cents: number | null; onCommit: (c: number | null) => void; label: string; placeholder?: string }) {
  const [v, setV] = useState(cents == null ? "" : num(cents));
  useEffect(() => setV(cents == null ? "" : num(cents)), [cents]);
  return (
    <span className="relative inline-flex w-full min-w-[96px] max-w-[130px] items-center">
      <span className="pointer-events-none absolute left-2 text-xs text-muted">R$</span>
      <input inputMode="decimal" aria-label={label} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)}
        onBlur={() => onCommit(parseMoney(v))} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="h-9 w-full rounded border border-line bg-surface pl-8 pr-2 text-right text-sm tabular-nums focus:border-ink focus:outline-none" />
    </span>
  );
}

/** Cria o conjunto como produto do site (fica oculto até você revisar e ativar). */
function CreateOnSite({ k, disabled }: { k: KitData; disabled: string | null }) {
  const [st, setSt] = useState<{ busy: boolean; id?: string; err?: string }>({ busy: false });
  if (st.id) return <a href={`/admin/produtos/${st.id}`} className="inline-flex h-9 items-center rounded bg-success/10 px-3 text-xs font-medium text-success" data-kit-created>Criado no site · abrir produto →</a>;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className="h-9 rounded border border-ink/70 px-3 text-xs hover:bg-ink hover:text-canvas disabled:opacity-40" disabled={!!disabled || st.busy} title={disabled ?? "Cria o produto-conjunto no site (oculto, para revisar e ativar)"} data-kit-create
        onClick={async () => { setSt({ busy: true }); const r = await createKitProductAction({ name: k.name, code: k.code, description: k.description, priceCents: k.priceCents, items: k.items.filter((i) => i.variantId) }); setSt(r.ok ? { busy: false, id: r.data.id } : { busy: false, err: r.error }); }}>
        {st.busy ? "Criando…" : "Criar produto no site"}</button>
      {(st.err || disabled) && <span className={`text-[11px] ${st.err ? "text-danger" : "text-muted"}`}>{st.err ?? disabled}</span>}
    </span>
  );
}

/** IPI do produto (%): cada produto tem a sua alíquota; salva no sistema ao sair do campo. */
function IpiInput({ value, label, onSave }: { value: number | undefined; label: string; onSave: (v: number | null) => Promise<string | null> }) {
  const show = (v: number | undefined) => (v == null ? "" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const [v, setV] = useState(show(value));
  const [st, setSt] = useState<"" | "saving" | "ok" | "err">("");
  const [err, setErr] = useState("");
  useEffect(() => setV(show(value)), [value]);
  const commit = async () => {
    const t = v.replace(",", ".").replace(/[^\d.]/g, "");
    const n = t === "" ? null : Number(t);
    if (n != null && (!Number.isFinite(n) || n > 100)) { setSt("err"); setErr("0 a 100"); return; }
    if ((n ?? undefined) === value) return;
    setSt("saving"); const e = await onSave(n); if (e) { setSt("err"); setErr(e); } else { setSt("ok"); setTimeout(() => setSt(""), 1500); }
  };
  return (
    <span className="inline-flex flex-col items-end">
      <span className="relative inline-flex w-[68px] items-center">
        <input inputMode="decimal" aria-label={label} value={v} placeholder="0" onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} data-sim-ipi
          className={`h-9 w-full rounded border bg-surface pl-2 pr-6 text-right text-sm tabular-nums focus:outline-none ${st === "err" ? "border-danger" : "border-line focus:border-ink"}`} />
        <span className="pointer-events-none absolute right-2 text-xs text-muted">%</span>
      </span>
      <span className={`mt-0.5 h-3 text-[10px] ${st === "err" ? "text-danger" : "text-muted"}`}>{st === "saving" ? "salvando…" : st === "ok" ? "salvo" : st === "err" ? err : ""}</span>
    </span>
  );
}

/** Custo do produto: valor inteiro puxado do sistema. "Simular outro" permite testar um custo diferente. */
function CostCell({ r, cost, tag, simulated, onCommit }: { r: SimRow; cost: number | null; tag: string | null; simulated: boolean; onCommit: (c: number | null) => void }) {
  const [edit, setEdit] = useState(false);
  if (edit || simulated) return (
    <div><MoneyInput cents={cost} label={`Custo de ${r.name}`} placeholder="custo" onCommit={(c) => { onCommit(c); if (c == null) setEdit(false); }} />
      <p className="mt-0.5 text-[11px]"><span className="text-warning">custo simulado</span> · <button type="button" className="link" onClick={() => { onCommit(null); setEdit(false); }}>voltar ao do sistema</button></p></div>
  );
  return (
    <div className="min-w-[110px] max-w-[150px] tabular-nums">{cost != null ? <span className="font-medium">{brl(cost)}</span> : <span className="text-danger">sem custo no sistema</span>}
      <p className="text-[11px] leading-snug text-muted">{tag ?? "cadastre o custo no Estoque ou no produto"} · <button type="button" className="link" onClick={() => setEdit(true)} data-sim-cost-edit>simular outro</button></p></div>
  );
}

export function LojistaSimulator({ rows, categories, kits: savedKits, ipi: savedIpi }: { rows: SimRow[]; categories: string[]; kits: KitData[]; ipi: Record<string, number> }) {
  const [s, setS] = useState<State>(INITIAL);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [onlyCost, setOnlyCost] = useState(false);
  const [bulkPct, setBulkPct] = useState("");
  const [kits, setKits] = useState<KitData[]>(savedKits);
  const [ipi, setIpi] = useState<Record<string, number>>(savedIpi);
  const ipiOf = (r: SimRow) => ipi[r.productId] ?? 0;
  const saveIpi = async (productId: string, v: number | null) => {
    const r = await setIpiAction(productId, v); if (!r.ok) return r.error;
    setIpi((m) => { const n = { ...m }; if (v == null) delete n[productId]; else n[productId] = v; return n; }); return null;
  };
  const [kitsDirty, setKitsDirty] = useState(false);
  const [kitsMsg, setKitsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [kitsBusy, setKitsBusy] = useState(false);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const editKits = (fn: (k: KitData[]) => KitData[]) => { setKits(fn); setKitsDirty(true); setKitsMsg(null); };
  const saveKits = async () => { setKitsBusy(true); const r = await saveKitsAction(kits); setKitsBusy(false); if (!r.ok) return setKitsMsg({ ok: false, text: r.error }); setKitsDirty(false); setKitsMsg({ ok: true, text: "Conjuntos salvos." }); };
  const [pdfTitle, setPdfTitle] = useState("Tabela de preços");
  const [pdf, setPdf] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const [withKits, setWithKits] = useState(true);

  // simulação fica salva só neste navegador
  useEffect(() => { try { const raw = localStorage.getItem(KEY); if (raw) setS({ ...INITIAL, ...JSON.parse(raw) }); } catch { /* sem armazenamento */ } setLoaded(true); }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sem armazenamento */ } }, [s, loaded]);

  const fees: Fees = { taxPct: parsePct(s.taxPct), others: s.others.map((o) => ({ name: o.name, pct: parsePct(o.pct) })) };
  const totalFees = feesPct(fees);
  const target = parsePct(s.target);
  const costOf = (r: SimRow) => s.costs[r.id] ?? (s.costSource === "medio" ? r.avgCostCents ?? r.costFinalCents : r.costFinalCents ?? r.avgCostCents);
  const costTag = (r: SimRow) => (s.costs[r.id] != null ? "simulado" : s.costSource === "medio" ? (r.avgCostCents != null ? "custo médio" : r.costFinalCents != null ? "do cadastro (sem custo médio)" : null) : r.costFinalCents != null ? "do cadastro" : r.avgCostCents != null ? "custo médio (sem custo no cadastro)" : null);
  const priceOf = (r: SimRow) => s.prices[r.id] ?? r.sitePriceCents;

  const list = useMemo(() => {
    const t = q.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return rows.filter((r) => (!cat || r.category === cat) && (!onlyCost || costOf(r) != null) &&
      (!t || `${r.code} ${r.sku} ${r.name} ${r.variant ?? ""}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(t)));
  }, [rows, q, cat, onlyCost, s.costs, s.costSource]); // eslint-disable-line react-hooks/exhaustive-deps

  const calc = list.map((r) => ({ r, cost: costOf(r), price: priceOf(r), ipiPct: ipiOf(r), tot: withIpi(priceOf(r), ipiOf(r)), m: margin(priceOf(r), costOf(r), fees), suggested: priceForMargin(costOf(r), fees, target) }));
  const kitCalc = kits.map((k) => {
    const parts = k.items.map((i) => ({ i, r: byId.get(i.variantId) ?? null }));
    const costs = parts.map((x) => (x.r ? costOf(x.r) : null));
    const cost = parts.length && costs.every((c) => c != null) ? parts.reduce((a, x, n) => a + costs[n]! * x.i.qty, 0) : null;
    const sumPrices = parts.length && parts.every((x) => x.r && priceOf(x.r) != null) ? parts.reduce((a, x) => a + priceOf(x.r!)! * x.i.qty, 0) : null;
    // IPI item a item: o do item no conjunto (se informado), senão o do produto
    const itemIpi = parts.map((x) => x.i.ipiPct ?? (x.r ? ipiOf(x.r) : 0));
    const ki = kitIpi(k.priceCents, parts.map((x, n) => ({ weightCents: x.r && (priceOf(x.r) ?? costs[n]) != null ? (priceOf(x.r) ?? costs[n]!) * x.i.qty : null, ipiPct: itemIpi[n] })));
    return { k, parts, costs, cost, sumPrices, itemIpi, ki, ipiPct: ki.effPct, tot: ki.totalCents == null ? null : { ipiCents: ki.ipiCents, totalCents: ki.totalCents }, m: margin(k.priceCents, cost, fees), suggested: priceForMargin(cost, fees, target) };
  });
  const valid = calc.filter((c) => c.m);
  const sumPrice = valid.reduce((a, c) => a + c.price!, 0), sumProfit = valid.reduce((a, c) => a + c.m!.profitCents, 0);
  const losses = valid.filter((c) => c.m!.profitCents < 0).length, below = valid.filter((c) => c.m!.marginPct >= 0 && c.m!.marginPct < target).length;

  const set = (patch: Partial<State>) => setS((x) => ({ ...x, ...patch }));
  const setPrice = (id: string, c: number | null) => setS((x) => { const p = { ...x.prices }; if (c == null) delete p[id]; else p[id] = c; return { ...x, prices: p }; });
  const setCost = (id: string, c: number | null) => setS((x) => { const p = { ...x.costs }; if (c == null) delete p[id]; else p[id] = c; return { ...x, costs: p }; });
  const applyTarget = () => {
    setS((x) => { const p = { ...x.prices }; for (const c of calc) if (c.suggested != null) p[c.r.id] = c.suggested; return { ...x, prices: p }; });
    if (kitCalc.some((c) => c.suggested != null)) editKits((ks) => ks.map((k) => { const c = kitCalc.find((x) => x.k.id === k.id); return c?.suggested != null ? { ...k, priceCents: c.suggested } : k; }));
  };
  const applyBulk = () => {
    const f = 1 + parsePct(bulkPct) / 100;
    setS((x) => { const p = { ...x.prices }; for (const c of calc) if (c.price != null) p[c.r.id] = Math.round(c.price * f); return { ...x, prices: p }; });
    if (kits.some((k) => k.priceCents != null)) editKits((ks) => ks.map((k) => (k.priceCents != null ? { ...k, priceCents: Math.round(k.priceCents * f) } : k)));
    setBulkPct("");
  };
  const resetPrices = () => setS((x) => { const p = { ...x.prices }, co = { ...x.costs }; for (const c of calc) { delete p[c.r.id]; delete co[c.r.id]; } return { ...x, prices: p, costs: co }; });

  const csv = () => {
    const head = ["Código", "SKU", "Produto", "Variação", "Categoria", "Custo", "Origem do custo", "Preço do site", "Preço de venda", "IPI %", "IPI R$", "Total p/ cliente (com IPI)", "Imposto R$", "Outras taxas R$", "Lucro R$", "Margem %", `Preço p/ ${pct(target)}`];
    const lines = calc.map(({ r, cost, price, ipiPct, tot, m, suggested }) => [r.code, r.sku, r.name, r.variant ?? "", r.category, cost != null ? num(cost) : "", costTag(r) ?? "", r.sitePriceCents != null ? num(r.sitePriceCents) : "", price != null ? num(price) : "", String(ipiPct).replace(".", ","), tot ? num(tot.ipiCents) : "", tot ? num(tot.totalCents) : "",
      m ? num(m.taxCents) : "", m ? num(m.otherCents) : "", m ? num(m.profitCents) : "", m ? m.marginPct.toFixed(1).replace(".", ",") : "", suggested != null ? num(suggested) : ""]);
    const body = [`Imposto ${pct(fees.taxPct)}; ${fees.others.filter((o) => o.pct).map((o) => `${o.name || "Taxa"} ${pct(o.pct)}`).join("; ")}`, head.join(";"), ...lines.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";"))].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" })); a.download = "lojista-tabela-simulacao.csv"; a.click(); URL.revokeObjectURL(a.href);
  };

  const gerarTabela = async () => {
    const items = calc.filter((c) => c.tot && c.tot.totalCents > 0).map((c) => ({ id: c.r.id, priceCents: c.tot!.totalCents, ipiPct: c.ipiPct }));
    const kitsPdf = withKits ? kitCalc.filter((c) => c.tot && c.k.items.length && c.k.name.trim().length >= 2).map((c) => ({ name: c.k.name, code: c.k.code, description: c.k.description, items: c.k.items, priceCents: c.tot!.totalCents, ipiPct: Math.round(c.ipiPct * 100) / 100 })) : [];
    if (!items.length && !kitsPdf.length) return setPdf({ busy: false, error: "Nenhum item ou conjunto com preço de venda." });
    setPdf({ busy: true, error: null });
    try {
      const res = await fetch("/api/admin/lojista-tabela/pdf", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: pdfTitle, items, kits: kitsPdf }) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); return setPdf({ busy: false, error: j.error ?? "Não foi possível gerar o PDF." }); }
      const blob = await res.blob(), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "tabela.pdf"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setPdf({ busy: false, error: null });
    } catch { setPdf({ busy: false, error: "Falha de conexão ao gerar o PDF." }); }
  };

  const inp = "h-10 w-full rounded border border-line bg-surface px-3 text-sm focus:border-ink focus:outline-none";
  return (
    <>
      <section className="card mb-4 p-5" data-sim-fees>
        <div className="grid gap-5 lg:grid-cols-[1fr_1.6fr_1fr]">
          <div>
            <p className="label mb-2">Imposto</p>
            <label className="block text-xs text-muted">Imposto (% sobre o preço de venda)
              <input className={`${inp} mt-1`} inputMode="decimal" value={s.taxPct} onChange={(e) => set({ taxPct: e.target.value })} placeholder="Ex.: 8,5" data-sim-tax /></label>
            <label className="mt-3 block text-xs text-muted">Custo usado
              <select className={`${inp} mt-1`} value={s.costSource} onChange={(e) => set({ costSource: e.target.value as State["costSource"] })} aria-label="Custo usado">
                <option value="medio">Custo médio do Estoque</option><option value="cadastro">Custo final do cadastro do produto</option>
              </select></label>
          </div>
          <div>
            <p className="label mb-2">Outras taxas (% sobre o preço de venda)</p>
            <ul className="space-y-2">
              {s.others.map((o, i) => (
                <li key={i} className="flex gap-2">
                  <input className={inp} value={o.name} placeholder="Nome da taxa" aria-label={`Nome da taxa ${i + 1}`} onChange={(e) => set({ others: s.others.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                  <input className={`${inp} !w-28 text-right`} inputMode="decimal" value={o.pct} placeholder="%" aria-label={`Percentual da taxa ${i + 1}`} data-sim-fee={i} onChange={(e) => set({ others: s.others.map((x, k) => (k === i ? { ...x, pct: e.target.value } : x)) })} />
                  <button type="button" className="h-10 shrink-0 px-2 text-sm text-danger" aria-label={`Remover taxa ${i + 1}`} onClick={() => set({ others: s.others.filter((_, k) => k !== i) })}>×</button>
                </li>
              ))}
            </ul>
            <button type="button" className="link mt-2 text-sm" onClick={() => set({ others: [...s.others, { name: "", pct: "" }] })} data-sim-add-fee>+ Adicionar taxa</button>
          </div>
          <div>
            <p className="label mb-2">Resumo</p>
            <p className="text-sm">Imposto + taxas: <b className="tabular-nums">{pct(totalFees)}</b> abatidos do preço de venda</p>
            <p className="mt-1 text-xs text-muted">O custo do produto entra em R$ (valor inteiro). Lucro = venda − custo − {pct(totalFees)} da venda. O IPI de cada produto é somado ao valor de venda e repassado ao cliente.</p>
            <label className="mt-3 block text-xs text-muted">Margem desejada (%)
              <input className={`${inp} mt-1`} inputMode="decimal" value={s.target} onChange={(e) => set({ target: e.target.value })} data-sim-target /></label>
            {totalFees + target >= 100 && <p className="mt-1 text-xs text-danger">Imposto + taxas + margem passam de 100%: não há preço possível.</p>}
          </div>
        </div>
      </section>

      <div className="kpis mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-sim-summary>
        <div className="card p-4"><p className="label">Itens na simulação</p><p className="mt-1 text-xl font-medium">{list.length}</p><p className="text-xs text-muted">{list.length - valid.length} sem custo ou sem preço</p></div>
        <div className="card p-4"><p className="label">Margem média</p><p className={`mt-1 text-xl font-medium ${sumProfit < 0 ? "text-danger" : ""}`}>{sumPrice ? pct((sumProfit / sumPrice) * 100) : "—"}</p><p className="text-xs text-muted">Ponderada pelo preço (1 unidade de cada)</p></div>
        <div className="card p-4"><p className="label">Lucro somado</p><p className="mt-1 text-xl font-medium">{brl(sumProfit)}</p><p className="text-xs text-muted">Vendendo 1 unidade de cada item</p></div>
        <div className="card p-4"><p className="label">Abaixo da meta</p><p className={`mt-1 text-xl font-medium ${losses ? "text-danger" : ""}`}>{below + losses}</p><p className="text-xs text-muted">{losses} com prejuízo · meta {pct(target)}</p></div>
      </div>

      <div className="card mb-4 flex flex-wrap items-end gap-3 border-l-4 border-l-brand p-4 text-sm" data-sim-pdf>
        <div className="min-w-[220px] flex-1"><p className="font-medium">Gerar tabela em PDF</p><p className="text-xs text-muted">Com logo, cores e contatos da empresa: foto, nome, código, descrição e o valor total para o cliente (venda + IPI). Vale para os itens filtrados com preço; os conjuntos com preço saem numa seção própria.</p></div>
        <label className="block text-xs text-muted">Título<input className={`${inp} mt-1 !w-56`} value={pdfTitle} maxLength={80} onChange={(e) => setPdfTitle(e.target.value)} /></label>
        <label className="flex h-10 items-center gap-2"><input type="checkbox" checked={withKits} onChange={(e) => setWithKits(e.target.checked)} />Incluir conjuntos</label>
        <button type="button" className="h-10 rounded bg-accent px-5 text-accent-ink" onClick={gerarTabela} disabled={pdf.busy} data-sim-gerar>{pdf.busy ? "Gerando…" : "Gerar tabela"}</button>
        {pdf.error && <p className="w-full text-xs text-danger" role="alert">{pdf.error}</p>}
      </div>

      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4 text-sm" data-sim-tools>
        <label className="block min-w-[200px] flex-1 text-xs text-muted">Buscar<input className={`${inp} mt-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, SKU ou nome" /></label>
        <label className="block text-xs text-muted">Categoria<select className={`${inp} mt-1`} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="flex h-10 items-center gap-2"><input type="checkbox" checked={onlyCost} onChange={(e) => setOnlyCost(e.target.checked)} />Só com custo</label>
        <div className="flex items-end gap-2">
          <button type="button" className="h-10 rounded bg-accent px-3 text-accent-ink" onClick={applyTarget} disabled={totalFees + target >= 100} data-sim-apply-target>Preços pela margem de {pct(target)}</button>
          <label className="block text-xs text-muted">Reajustar preços (%)<input className={`${inp} mt-1 !w-24`} inputMode="decimal" value={bulkPct} onChange={(e) => setBulkPct(e.target.value)} placeholder="Ex.: 5 ou -3" /></label>
          <button type="button" className="h-10 rounded border border-line px-3 hover:bg-ink/5" onClick={applyBulk} disabled={!parsePct(bulkPct)} data-sim-bulk>Aplicar</button>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" className="h-10 rounded border border-line px-3 hover:bg-ink/5" onClick={resetPrices} data-sim-reset>Voltar aos valores do sistema</button>
          <button type="button" className="h-10 rounded border border-line px-3 hover:bg-ink/5" onClick={csv}>Baixar planilha (CSV)</button>
        </div>
        <p className="w-full text-xs text-muted">Simulação: nada aqui muda preços, custos ou outras abas. Ajustes ficam guardados só neste navegador. Ações acima valem para os itens filtrados.</p>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm" data-sim-table>
          <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted">
            <tr>{["Foto", "Produto", "Custo (R$)", "Preço do site", "Preço de venda", "IPI", "Total cliente (c/ IPI)", "Imposto + taxas", "Lucro", "Margem", `Preço p/ ${pct(target)}`].map((h) => <th key={h} className="px-2 py-3 align-bottom font-normal leading-tight">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {calc.map(({ r, cost, price, ipiPct, tot, m, suggested }) => {
              const tone = !m ? "" : m.profitCents < 0 ? "text-danger" : m.marginPct < target ? "text-warning" : "text-success";
              return (
                <tr key={r.id} data-sim-row={r.sku}>
                  <td className="px-2 py-2"><span className="block h-10 w-10 overflow-hidden rounded border border-line bg-white">{r.image && <img src={r.image} alt="" className="h-full w-full object-contain" loading="lazy" />}</span></td>
                  <td className="min-w-[140px] max-w-[240px] px-2 py-2"><p className="font-medium leading-snug">{r.name}</p><p className="text-xs text-muted">{[r.code, r.variant, r.category].filter(Boolean).join(" · ")}</p></td>
                  <td className="px-2 py-2" data-stack="1"><CostCell r={r} cost={cost ?? null} tag={costTag(r)} simulated={s.costs[r.id] != null}
                    onCommit={(c) => setCost(r.id, c != null && c !== (s.costSource === "medio" ? r.avgCostCents ?? r.costFinalCents : r.costFinalCents ?? r.avgCostCents) ? c : null)} /></td>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums text-muted">{brl(r.sitePriceCents)}</td>
                  <td className="px-2 py-2" data-stack="1"><MoneyInput cents={price ?? null} label={`Preço de venda de ${r.name}`} placeholder="preço" onCommit={(c) => setPrice(r.id, c != null && c !== r.sitePriceCents ? c : null)} />
                    {s.prices[r.id] != null && <p className="mt-0.5 text-[11px] text-warning">simulado</p>}</td>
                  <td className="px-2 py-2 text-right"><IpiInput value={ipi[r.productId]} label={`IPI de ${r.name}`} onSave={(v) => saveIpi(r.productId, v)} /></td>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums" data-sim-total>{tot ? <><b>{brl(tot.totalCents)}</b>{ipiPct ? <p className="text-[11px] text-muted">+ IPI {pct(ipiPct)} = {brl(tot.ipiCents)}</p> : <p className="text-[11px] text-muted">sem IPI</p>}</> : "—"}</td>
                  <td className="min-w-[120px] max-w-[170px] px-2 py-2 tabular-nums">{m ? <><span className="whitespace-nowrap">− {brl(m.taxCents + m.otherCents)}</span><span className="block text-xs text-muted">({pct(totalFees)} da venda)</span><p className="text-[11px] leading-snug text-muted">imposto {pct(fees.taxPct)} = {brl(m.taxCents)} · taxas {pct(totalFees - fees.taxPct)} = {brl(m.otherCents)}</p></> : price ? <span className="text-xs text-muted">{pct(totalFees)} da venda</span> : "—"}</td>
                  <td className={`whitespace-nowrap px-2 py-2 font-medium tabular-nums ${tone}`}>{m ? brl(m.profitCents) : "—"}</td>
                  <td className={`whitespace-nowrap px-2 py-2 font-medium tabular-nums ${tone}`} data-sim-margin>{m ? pct(m.marginPct) : "—"}{m?.markupX && <p className="text-[11px] font-normal text-muted">{m.markupX.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}× o custo</p>}</td>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums">{suggested != null ? <button type="button" className="link" title="Usar este preço" onClick={() => setPrice(r.id, suggested)}>{brl(suggested)}</button> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {calc.length === 0 && <p className="p-8 text-center text-sm text-muted">Nenhum item com esses filtros.</p>}
      </div>

      <section className="mt-10" aria-labelledby="sim-conjuntos" data-sim-kits>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="sim-conjuntos" className="font-sans text-xl font-medium">Conjuntos</h2>
            <p className="text-sm text-muted">Monte conjuntos para vender com até {MAX_KIT_ITEMS} itens. O custo é a soma dos custos dos itens; imposto e taxas em % saem do preço do conjunto, e o IPI de cada item (informe no campo % ao lado do item; em branco usa o IPI do produto) é somado ao total do cliente.</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {kitsMsg && <span className={`text-sm ${kitsMsg.ok ? "text-success" : "text-danger"}`} role="status">{kitsMsg.text}</span>}
            {kitsDirty && !kitsMsg && <span className="text-sm text-warning">Alterações não salvas</span>}
            <button type="button" className="h-10 rounded border border-line px-4 text-sm hover:bg-ink/5" onClick={() => editKits((ks) => [...ks, { id: newId(), name: "", code: "", description: "", items: [{ variantId: "", qty: 1 }], priceCents: null }])} data-kit-new>+ Novo conjunto</button>
            <button type="button" className="h-10 rounded bg-accent px-4 text-sm text-accent-ink disabled:opacity-50" disabled={!kitsDirty || kitsBusy} onClick={saveKits} data-kit-save>{kitsBusy ? "Salvando…" : "Salvar conjuntos"}</button>
          </div>
        </div>
        {kits.length === 0 && <p className="card p-8 text-center text-sm text-muted">Nenhum conjunto. Clique em “+ Novo conjunto” para montar, por exemplo, ombrelone + base + capa.</p>}
        <ul className="space-y-3">
          {kitCalc.map(({ k, parts, costs, cost, sumPrices, itemIpi, ki: kipi, ipiPct, tot, m, suggested }, ki) => {
            const tone = !m ? "" : m.profitCents < 0 ? "text-danger" : m.marginPct < target ? "text-warning" : "text-success";
            const upd = (patch: Partial<KitData>) => editKits((ks) => ks.map((x) => (x.id === k.id ? { ...x, ...patch } : x)));
            const updItem = (n: number, patch: Partial<KitItem>) => upd({ items: k.items.map((it, j) => (j === n ? { ...it, ...patch } : it)) });
            return (
              <li key={k.id} className="card grid gap-4 p-4 xl:grid-cols-[0.9fr_2.2fr_1fr]" data-kit={ki}>
                <div className="space-y-2">
                  <label className="block text-xs text-muted">Nome do conjunto *<input className={`${inp} mt-1`} value={k.name} onChange={(e) => upd({ name: e.target.value })} placeholder="Ex.: Kit Ombrelone Elos 3,50 + Base" data-kit-name /></label>
                  <div className="flex gap-2">
                    <label className="block w-32 text-xs text-muted">Código<input className={`${inp} mt-1`} value={k.code} onChange={(e) => upd({ code: e.target.value })} placeholder="KIT-001" /></label>
                    <label className="block flex-1 text-xs text-muted">Descrição (vai no PDF)<input className={`${inp} mt-1`} value={k.description} onChange={(e) => upd({ description: e.target.value })} /></label>
                  </div>
<div className="flex flex-wrap items-center gap-3">
                    <CreateOnSite k={k} disabled={kitsDirty ? "Salve os conjuntos antes" : k.name.trim().length < 2 ? "Dê um nome ao conjunto" : !k.items.some((i) => i.variantId) ? "Escolha os itens" : null} />
                                      <button type="button" className="text-xs text-danger hover:underline" onClick={() => editKits((ks) => ks.filter((x) => x.id !== k.id))}>Excluir conjunto</button>
                  </div>
                </div>
                <div>
                  <p className="label mb-2">Itens do conjunto ({k.items.length}/{MAX_KIT_ITEMS})</p>
                  <ul className="space-y-2">
                    {parts.map(({ i, r }, n) => (
                      <li key={n} data-kit-item={n}><div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                        <span className="block h-10 w-10 shrink-0 overflow-hidden rounded border border-line bg-white">{r?.image && <img src={r.image} alt="" className="h-full w-full object-contain" />}</span>
                        <select className={`${inp} min-w-0 basis-[calc(100%-48px)] sm:flex-1 sm:basis-auto`} value={i.variantId} onChange={(e) => updItem(n, { variantId: e.target.value })} aria-label={`Item ${n + 1} do conjunto`}>
                          <option value="">Escolha o produto…</option>
                          {rows.map((o) => <option key={o.id} value={o.id}>{[o.code, o.name, o.variant].filter(Boolean).join(" · ")}</option>)}
                        </select>
                        <input className={`${inp} !w-14 px-1 text-center`} inputMode="numeric" value={i.qty} aria-label={`Quantidade do item ${n + 1}`} onChange={(e) => updItem(n, { qty: Math.min(99, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) })} />
                        <label className="relative inline-flex w-[72px] shrink-0 items-center" title="IPI deste item no conjunto. Em branco: o IPI do produto na tabela acima.">
                          <input className={`${inp} pr-6 text-right ${i.ipiPct != null ? "border-warning" : ""}`} inputMode="decimal" aria-label={`IPI do item ${n + 1}`} data-kit-ipi={n}
                            placeholder={r ? String(ipiOf(r)).replace(".", ",") : "0"} defaultValue={i.ipiPct == null ? "" : String(i.ipiPct).replace(".", ",")} key={`${k.id}-${n}-${i.variantId}`}
                            onBlur={(e) => { const t = e.target.value.replace(",", ".").replace(/[^\d.]/g, ""); const v = t === "" ? null : Math.min(100, Number(t)); if ((v ?? null) !== (i.ipiPct ?? null)) updItem(n, { ipiPct: v }); }}
                            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
                          <span className="pointer-events-none absolute right-2 text-xs text-muted">%</span>
                        </label>
                        <span className="ml-auto w-24 shrink-0 text-right text-xs tabular-nums sm:ml-0">{r ? (costs[n] != null ? <>{brl(costs[n]! * i.qty)}<span className="block text-[10px] text-muted">custo</span></> : <span className="text-danger">sem custo</span>) : ""}</span>
                        <button type="button" className="h-10 px-1 text-danger" aria-label={`Remover item ${n + 1}`} onClick={() => upd({ items: k.items.filter((_, j) => j !== n) })}>×</button></div>
                        {r && kipi.allocs[n] != null && <p className="mt-1 pl-12 text-[11px] text-muted" data-kit-ipi-line={n}>Valor no conjunto {brl(kipi.allocs[n])} · IPI {itemIpi[n].toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%{i.ipiPct != null ? " (deste conjunto)" : " (do produto)"} = {brl(kipi.ipi[n])}</p>}
                      </li>
                    ))}
                  </ul>
                  {k.items.length < MAX_KIT_ITEMS && <button type="button" className="link mt-2 text-sm" onClick={() => upd({ items: [...k.items, { variantId: "", qty: 1 }] })} data-kit-add-item>+ Adicionar item</button>}
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between"><span className="text-muted">Custo do conjunto</span><b className="tabular-nums">{brl(cost)}</b></div>
                  {sumPrices != null && <div className="flex justify-between text-xs"><span className="text-muted">Soma dos preços avulsos</span><span className="tabular-nums">{brl(sumPrices)}</span></div>}
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Preço do conjunto</span><MoneyInput cents={k.priceCents} label={`Preço do conjunto ${k.name}`} placeholder="preço" onCommit={(c) => upd({ priceCents: c })} /></div>
                  <div className="flex justify-between text-xs"><span className="text-muted">Imposto + taxas ({pct(totalFees)})</span><span className="tabular-nums">{m ? `− ${brl(m.taxCents + m.otherCents)}` : "—"}</span></div>
                  <div className="flex justify-between text-xs" title="Soma do IPI de cada item, calculado sobre o valor do item no conjunto"><span className="text-muted">+ IPI dos itens ({ipiPct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% do conjunto)</span><span className="tabular-nums">{tot ? brl(tot.ipiCents) : "—"}</span></div>
                  <div className="flex justify-between font-medium" data-kit-total><span>Total p/ cliente (com IPI)</span><span className="tabular-nums">{tot ? brl(tot.totalCents) : "—"}</span></div>
                  <div className={`flex justify-between font-medium ${tone}`}><span>Lucro · margem</span><span className="tabular-nums" data-kit-margin>{m ? `${brl(m.profitCents)} · ${pct(m.marginPct)}` : "—"}</span></div>
                  {sumPrices != null && k.priceCents != null && k.priceCents < sumPrices && <p className="text-right text-xs text-muted">Desconto de {pct(((sumPrices - k.priceCents) / sumPrices) * 100)} sobre os itens avulsos</p>}
                  <div className="flex justify-between text-xs"><span className="text-muted">Preço p/ {pct(target)}</span>{suggested != null ? <button type="button" className="link tabular-nums" onClick={() => upd({ priceCents: suggested })}>{brl(suggested)}</button> : <span>—</span>}</div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
