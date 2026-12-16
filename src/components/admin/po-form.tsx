"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { createPoAction, createSupplierFromPoAction, lookupSupplierCnpjAction, updatePoAction } from "@/modules/admin/purchase-order-actions";
import { appendFiles } from "@/lib/upload-client";
import { formatBRL } from "@/lib/money";
import { formatCnpj } from "@/modules/companies/cnpj";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

type Link_ = { supplierId: string; leadDays: number | null; leadLabel: string | null; code: string | null };
type V = { id: string; sku: string; name: string; imageUrl?: string | null; links: Link_[] };
export type PoSupplier = { id: string; name: string; legalName?: string; cnpj?: string | null; contact?: string | null; phone?: string | null; email?: string | null };
export type PoCompany = { brandName: string; legalName: string | null; cnpj: string | null; address: string | null; phone: string | null; email: string | null };
export type PoFormItem = { id?: string | null; kind: "produto" | "livre"; variantId: string; description: string; unit: string; quantity: string; unitCost: string; ipi: string; notes: string; imageUrl: string; received?: number };
export type PoFormValue = { supplierId: string; orderedAt: string; promisedAt: string; buyer: string; supplierRef: string; paymentTerms: string; notes: string; items: PoFormItem[] };

const todayBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const blank = (): PoFormItem => ({ kind: "livre", variantId: "", description: "", unit: "un", quantity: "", unitCost: "", ipi: "", notes: "", imageUrl: "" });
const money = (s: string) => { const t = s.trim().replace(/[R$\s]/g, ""); if (!t) return null; const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t); return Number.isFinite(n) ? Math.round(n * 100) : null; };
const qty = (s: string) => { const t = s.trim(); if (!t) return null; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : null; };
const pct = (s: string) => { const t = s.trim().replace("%", "").replace(",", "."); if (!t) return 0; const n = Number(t); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null; };
const LEAD: Record<string, string> = { PRONTA_ENTREGA: "Pronta entrega", D15: "15 dias", D30: "30 dias", D60: "60 dias", D90: "90 dias", IMPORTACAO: "Importação" };
const plus = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00-03:00`); d.setUTCDate(d.getUTCDate() + n); return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }); };

/** Valores de uma linha: mercadoria, IPI e total (null quando falta valor ou quantidade). */
function lineCalc(it: PoFormItem) {
  const unit = money(it.unitCost); const q = qty(it.quantity); const p = pct(it.ipi);
  if (unit == null || q == null || p == null) return null;
  const goods = Math.round(unit * q); const ipi = Math.round((goods * p) / 100);
  return { goods, ipi, total: goods + ipi };
}

export function PoForm({ suppliers: initialSuppliers, variants, initial, id, code, company, nextCode }: {
  suppliers: PoSupplier[]; variants: V[]; initial?: PoFormValue; id?: string; code?: string; company: PoCompany; nextCode?: string;
}) {
  const [v, setV] = useState<PoFormValue>(initial ?? { supplierId: "", orderedAt: todayBR(), promisedAt: "", buyer: "", supplierRef: "", paymentTerms: "", notes: "", items: [blank()] });
  const [suppliers, setSuppliers] = useState<PoSupplier[]>(initialSuppliers);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof PoFormValue>(k: K, val: PoFormValue[K]) => setV((s) => ({ ...s, [k]: val }));
  const upd = (i: number, patch: Partial<PoFormItem>) => setV((s) => ({ ...s, items: s.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  const sup = suppliers.find((s) => s.id === v.supplierId) ?? null;
  const linkOf = (variantId: string) => variants.find((x) => x.id === variantId)?.links.find((l) => l.supplierId === v.supplierId) ?? null;
  const fromSupplier = useMemo(() => variants.filter((x) => x.links.some((l) => l.supplierId === v.supplierId)), [variants, v.supplierId]);
  const others = useMemo(() => variants.filter((x) => !x.links.some((l) => l.supplierId === v.supplierId)), [variants, v.supplierId]);
  const leadKnown = v.items.map((i) => (i.kind === "produto" && i.variantId ? linkOf(i.variantId)?.leadDays ?? null : null)).filter((d): d is number => d != null);
  const estimate = !v.promisedAt && leadKnown.length && v.orderedAt ? plus(v.orderedAt, Math.max(...leadKnown)) : null;
  const calcs = v.items.map(lineCalc);
  const priced = calcs.filter(Boolean) as NonNullable<ReturnType<typeof lineCalc>>[];
  const tot = { goods: priced.reduce((a, c) => a + c.goods, 0), ipi: priced.reduce((a, c) => a + c.ipi, 0), total: priced.reduce((a, c) => a + c.total, 0) };
  const companyMissing = !company.legalName || !company.cnpj;

  function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const payload = {
      ...v,
      items: v.items.filter((i) => i.variantId || i.description.trim() || i.quantity.trim()).map((i) => ({
        id: i.id ?? null, variantId: i.kind === "produto" ? i.variantId || null : null, description: i.kind === "livre" ? i.description : "", unit: i.unit,
        quantity: i.quantity, unitCost: i.unitCost, ipi: i.ipi, notes: i.notes, imageUrl: i.imageUrl || null,
      })),
    };
    start(async () => {
      const r = id ? await updatePoAction(id, payload) : await createPoAction(payload);
      if (!r.ok) { setError(r.error); return; }
      router.push(`/admin/ordens-compra/${id ?? (r.data as { id: string }).id}`); router.refresh();
    });
  }

  return (
    <form className="space-y-5" onSubmit={submit} data-po-form>
      {/* Cabeçalho no formato do documento: dados da empresa + número da OC */}
      <section className="card p-5" data-po-header>
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0">
            <Logo className="h-8" alt={company.brandName} />
            <div className="mt-3 space-y-0.5 text-sm">
              <p className="font-medium">{company.legalName ?? company.brandName}</p>
              {company.cnpj && <p className="text-muted">CNPJ {formatCnpj(company.cnpj)}</p>}
              {company.address && <p className="text-muted">{company.address}</p>}
              {(company.phone || company.email) && <p className="text-muted">{[company.phone, company.email].filter(Boolean).join(" · ")}</p>}
            </div>
            {companyMissing && <p className="mt-2 text-xs text-warning">Razão social e CNPJ da empresa ainda não estão preenchidos. <Link href="/admin/configuracoes" className="link">Preencher em Configurações</Link></p>}
          </div>
          <div className="text-right">
            <p className="label">Ordem de compra</p>
            <p className="mt-1 font-sans text-2xl font-medium" data-po-number>{code ?? nextCode ?? "Nova"}</p>
            {!code && <p className="text-xs text-muted">Número definido ao salvar</p>}
            <div className="mt-3 w-44 text-left"><Field label="Data do pedido *" htmlFor="po-ord"><Input id="po-ord" type="date" className="h-10" value={v.orderedAt} max={todayBR()} onChange={(e) => set("orderedAt", e.target.value)} required /></Field></div>
          </div>
        </div>
      </section>

      <SupplierBlock suppliers={suppliers} value={v.supplierId} sup={sup}
        onPick={(sid) => set("supplierId", sid)}
        onCreated={(s) => { setSuppliers((l) => [...l, s].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))); set("supplierId", s.id); }} />

      <section className="space-y-3" data-po-items>
        <h2 className="font-sans text-base font-medium">Itens comprados</h2>
        {v.items.map((it, i) => {
          const link = it.kind === "produto" && it.variantId ? linkOf(it.variantId) : null;
          const locked = (it.received ?? 0) > 0;
          const c = calcs[i];
          return (
            <div key={i} className="card p-4" data-po-item={i}>
              <div className="flex flex-col gap-4 sm:flex-row">
                <PhotoBox url={it.imageUrl} disabled={false} onChange={(url) => upd(i, { imageUrl: url })} onError={setError} />
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="grid gap-3 md:grid-cols-[10rem_1fr]">
                    <Select className="h-10" aria-label="Tipo do item" value={it.kind} disabled={locked} onChange={(e) => upd(i, { kind: e.target.value as PoFormItem["kind"], variantId: "", description: "" })}>
                      <option value="livre">Item avulso</option><option value="produto">Produto do site</option>
                    </Select>
                    {it.kind === "produto" ? (
                      <Select className="h-10" aria-label="Produto" value={it.variantId} disabled={locked} onChange={(e) => {
                        const vid = e.target.value; const img = variants.find((x) => x.id === vid)?.imageUrl ?? "";
                        upd(i, { variantId: vid, ...(img && !it.imageUrl ? { imageUrl: img } : {}) });
                      }}>
                        <option value="">Selecione o produto</option>
                        {fromSupplier.length > 0 && <optgroup label="Produtos deste fornecedor">{fromSupplier.map((x) => <option key={x.id} value={x.id}>{x.sku} · {x.name}</option>)}</optgroup>}
                        <optgroup label={v.supplierId ? "Outros produtos" : "Produtos"}>{others.map((x) => <option key={x.id} value={x.id}>{x.sku} · {x.name}</option>)}</optgroup>
                      </Select>
                    ) : (
                      <Input className="h-10" aria-label="Nome do item" placeholder="Nome do item (ex.: Lona acrílica 2 m — areia)" value={it.description} maxLength={200} disabled={locked} onChange={(e) => upd(i, { description: e.target.value })} />
                    )}
                  </div>
                  <Textarea rows={2} aria-label="Descrição do item" placeholder="Descrição: medidas, cor, acabamento, especificação…" value={it.notes} maxLength={1000} onChange={(e) => upd(i, { notes: e.target.value })} />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Quantidade *"><div className="flex gap-1.5"><Input className="h-10 min-w-0" inputMode="decimal" aria-label="Quantidade" value={it.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} /><Input className="h-10 w-16" aria-label="Unidade" value={it.unit} maxLength={12} onChange={(e) => upd(i, { unit: e.target.value })} /></div></Field>
                    <Field label="Valor unit. (R$)"><Input className="h-10" inputMode="decimal" aria-label="Valor unitário" placeholder="0,00" value={it.unitCost} onChange={(e) => upd(i, { unitCost: e.target.value })} /></Field>
                    <Field label="IPI (%)"><Input className="h-10" inputMode="decimal" aria-label="IPI" placeholder="0" value={it.ipi} onChange={(e) => upd(i, { ipi: e.target.value })} /></Field>
                    <div className="space-y-2 text-sm" data-po-line-total>
                      <p className="label">Total do item</p>
                      {c ? <><p className="text-base font-medium">{formatBRL(c.total)}</p><p className="text-xs text-muted">{formatBRL(c.goods)}{c.ipi ? ` + IPI ${formatBRL(c.ipi)}` : ""}</p></> : <p className="text-muted">{pct(it.ipi) == null ? <span className="text-danger">IPI inválido</span> : "—"}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      {link?.code && <>Código no fornecedor: {link.code} · </>}
                      {it.kind === "produto" && it.variantId && v.supplierId && <>Prazo do cadastro: {link ? (link.leadLabel ? LEAD[link.leadLabel] : "não informado") : "produto sem vínculo com este fornecedor"}</>}
                      {locked && <> · Já recebido: {it.received!.toLocaleString("pt-BR")} {it.unit}</>}
                    </span>
                    {!locked && <button type="button" className="text-danger hover:underline" onClick={() => setV((s) => ({ ...s, items: s.items.length > 1 ? s.items.filter((_, j) => j !== i) : [blank()] }))}>Remover item</button>}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={() => setV((s) => ({ ...s, items: [...s.items, blank()] }))}>+ Adicionar item</Button>
      </section>

      <section className="card ml-auto max-w-sm p-5 text-sm" data-po-totals>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
          <dt className="text-muted">Mercadorias</dt><dd>{formatBRL(tot.goods)}</dd>
          <dt className="text-muted">IPI</dt><dd>{formatBRL(tot.ipi)}</dd>
          <dt className="border-t border-line pt-2 font-medium">Total da OC</dt><dd className="border-t border-line pt-2 text-base font-medium">{formatBRL(tot.total)}</dd>
        </dl>
        {priced.length < v.items.length && <p className="mt-2 text-xs text-muted">Itens sem valor não entram no total.</p>}
      </section>

      <section className="card grid gap-4 p-5 md:grid-cols-2">
        <h2 className="font-sans text-base font-medium md:col-span-2">Condições</h2>
        <Field label="Entrega prometida pelo fornecedor" htmlFor="po-prom"><Input id="po-prom" type="date" className="h-10" value={v.promisedAt} min={v.orderedAt || undefined} onChange={(e) => set("promisedAt", e.target.value)} /></Field>
        <Field label="Condição de pagamento" htmlFor="po-pay"><Input id="po-pay" className="h-10" value={v.paymentTerms} maxLength={120} onChange={(e) => set("paymentTerms", e.target.value)} placeholder="Ex.: 30/60 dias, boleto" /></Field>
        <Field label="Responsável pela compra" htmlFor="po-buyer"><Input id="po-buyer" className="h-10" value={v.buyer} maxLength={80} onChange={(e) => set("buyer", e.target.value)} placeholder="Quem fez o pedido" /></Field>
        <Field label="Nº do pedido / cotação no fornecedor" htmlFor="po-ref"><Input id="po-ref" className="h-10" value={v.supplierRef} maxLength={60} onChange={(e) => set("supplierRef", e.target.value)} /></Field>
        <div className="md:col-span-2"><Field label="Observações" htmlFor="po-notes"><Textarea id="po-notes" rows={3} value={v.notes} maxLength={2000} onChange={(e) => set("notes", e.target.value)} placeholder="Frete, local de entrega, contato…" /></Field></div>
        <p className="text-xs text-muted md:col-span-2">
          {v.promisedAt ? "O atraso é contado a partir da data prometida pelo fornecedor." : estimate ? <>Sem data prometida: a entrega será estimada pelo prazo do cadastro do produto — <strong className="font-medium text-ink">{estimate}</strong>.</> : "Sem data prometida: informe a data combinada para acompanhar o atraso."}
        </p>
      </section>

      <p className="text-xs text-muted">A ordem de compra não altera o estoque: quando a mercadoria chegar, a entrada da nota continua em Estoque › Compras.</p>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Link href={id ? `/admin/ordens-compra/${id}` : "/admin/ordens-compra"} className="inline-flex h-10 items-center rounded px-4 text-sm hover:bg-ink/5">Cancelar</Link>
        <Button type="submit" className="h-10 px-5" disabled={pending}>{pending ? "Salvando…" : id ? `Salvar ${code ?? "OC"}` : "Criar ordem de compra"}</Button>
      </div>
    </form>
  );
}

/** Foto do item: envia para o armazenamento do site e guarda o endereço. */
function PhotoBox({ url, onChange, onError, disabled }: { url: string; onChange: (url: string) => void; onError: (m: string | null) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function send(f: File | undefined) {
    if (!f) return;
    setBusy(true); onError(null);
    try {
      const fd = new FormData(); await appendFiles(fd, [f], "image");
      const res = await fetch("/api/admin/uploads", { method: "POST", body: fd }); const json = await res.json();
      if (!res.ok) onError(`Erro ao enviar a foto: ${json.error?.message ?? "tente novamente"}`);
      else onChange(json.data[0].url);
    } catch (e) { onError(`Erro ao enviar a foto: ${e instanceof Error && e.message !== "Failed to fetch" ? e.message : "falha de conexão."}`); }
    finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  }
  return (
    <div className="w-28 shrink-0" data-po-photo>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => send(e.target.files?.[0])} disabled={disabled || busy} />
      {url ? (
        <div className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="Foto do item" className="h-28 w-28 rounded border border-line bg-white object-contain" />
          <div className="flex justify-between text-xs"><button type="button" className="link" onClick={() => ref.current?.click()} disabled={busy}>{busy ? "Enviando…" : "Trocar"}</button><button type="button" className="text-danger" onClick={() => onChange("")}>Remover</button></div>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} disabled={disabled || busy}
          className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded border border-dashed border-ink/30 text-xs text-muted hover:border-ink hover:text-ink">
          <span className="text-xl leading-none">+</span>{busy ? "Enviando…" : "Foto do item"}
        </button>
      )}
    </div>
  );
}

/** Fornecedor: escolher um cadastrado ou cadastrar um novo sem sair da OC. */
function SupplierBlock({ suppliers, value, sup, onPick, onCreated }: { suppliers: PoSupplier[]; value: string; sup: PoSupplier | null; onPick: (id: string) => void; onCreated: (s: PoSupplier) => void }) {
  const [open, setOpen] = useState(suppliers.length === 0);
  const [f, setF] = useState({ cnpj: "", legalName: "", tradeName: "", contact: "", phone: "", email: "", notes: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const up = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const lookup = () => start(async () => {
    setMsg(null);
    const r = await lookupSupplierCnpjAction(f.cnpj);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setF((s) => ({ ...s, legalName: r.data.legalName || s.legalName, tradeName: r.data.tradeName ?? s.tradeName, phone: r.data.phone ?? s.phone, email: (r.data.email ?? s.email).toLowerCase(), notes: r.data.address ? `Endereço: ${r.data.address}` : s.notes }));
    setMsg({ ok: true, text: "Dados preenchidos pelo CNPJ. Confira antes de cadastrar." });
  });
  const create = () => start(async () => {
    setMsg(null);
    const r = await createSupplierFromPoAction({ ...f, cnpj: f.cnpj || null });
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    onCreated(r.data); setOpen(false); setF({ cnpj: "", legalName: "", tradeName: "", contact: "", phone: "", email: "", notes: "" });
  });

  return (
    <section className="card p-5" data-po-supplier>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field label="Fornecedor *" htmlFor="po-sup">
            <Select id="po-sup" className="h-10" value={value} onChange={(e) => onPick(e.target.value)} required>
              <option value="">Selecione o fornecedor</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        </div>
        <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={() => { setOpen((o) => !o); setMsg(null); }} data-po-new-supplier>{open ? "Fechar cadastro" : "+ Novo fornecedor"}</Button>
      </div>

      {sup && !open && (
        <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {sup.legalName && sup.legalName !== sup.name && <div><dt className="inline text-muted">Razão social: </dt><dd className="inline">{sup.legalName}</dd></div>}
          <div><dt className="inline text-muted">CNPJ: </dt><dd className="inline">{sup.cnpj ? formatCnpj(sup.cnpj) : "—"}</dd></div>
          <div><dt className="inline text-muted">Contato: </dt><dd className="inline">{sup.contact ?? "—"}</dd></div>
          <div><dt className="inline text-muted">Telefone / e-mail: </dt><dd className="inline">{[sup.phone, sup.email].filter(Boolean).join(" · ") || "—"}</dd></div>
        </dl>
      )}

      {open && (
        <div className="mt-4 rounded border border-line bg-canvas/60 p-4" data-po-supplier-form>
          <p className="mb-3 text-sm font-medium">Cadastrar novo fornecedor</p>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="CNPJ" htmlFor="ns-cnpj"><div className="flex gap-2"><Input id="ns-cnpj" className="h-10" value={f.cnpj} onChange={up("cnpj")} placeholder="00.000.000/0000-00" maxLength={18} /><Button type="button" variant="secondary" className="h-10 shrink-0 px-3 text-sm" disabled={pending || f.cnpj.replace(/\W/g, "").length < 14} onClick={lookup}>Buscar</Button></div></Field>
            <Field label="Razão social *" htmlFor="ns-legal"><Input id="ns-legal" className="h-10" value={f.legalName} onChange={up("legalName")} maxLength={160} /></Field>
            <Field label="Nome fantasia" htmlFor="ns-trade"><Input id="ns-trade" className="h-10" value={f.tradeName} onChange={up("tradeName")} maxLength={160} /></Field>
            <Field label="Contato (vendedor)" htmlFor="ns-contact"><Input id="ns-contact" className="h-10" value={f.contact} onChange={up("contact")} maxLength={120} /></Field>
            <Field label="Telefone" htmlFor="ns-phone"><Input id="ns-phone" className="h-10" value={f.phone} onChange={up("phone")} maxLength={30} /></Field>
            <Field label="E-mail" htmlFor="ns-email"><Input id="ns-email" type="email" className="h-10" value={f.email} onChange={up("email")} maxLength={160} /></Field>
          </div>
          {f.notes && <p className="mt-2 text-xs text-muted">{f.notes}</p>}
          {msg && <div className="mt-3"><Notice tone={msg.ok ? "success" : "danger"}>{msg.text}</Notice></div>}
          <div className="mt-3 flex justify-end"><Button type="button" className="h-10 px-4 text-sm" disabled={pending || f.legalName.trim().length < 2} onClick={create}>{pending ? "Salvando…" : "Cadastrar e usar nesta OC"}</Button></div>
        </div>
      )}
    </section>
  );
}
