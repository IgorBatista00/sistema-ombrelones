import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/modules/auth/session";
import { getPurchaseOrder } from "@/modules/purchase-orders/service";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { fmtQty } from "@/modules/purchase-orders/rules";
import { formatCnpj } from "@/modules/companies/cnpj";
import { formatBRL } from "@/lib/money";
import { Logo } from "@/components/brand/logo";
import { PrintButton } from "@/components/admin/print-button";

export const metadata = { title: "Ordem de compra — documento" };
const d = (x: Date | null) => (x ? x.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
const pctFmt = (n: number | null) => (n == null || n === 0 ? "—" : `${n.toLocaleString("pt-BR")}%`);

/** Ordem de compra no formato de documento (para imprimir, salvar em PDF ou enviar ao fornecedor). */
export default async function PurchaseOrderDocument({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("STOCK");
  const { id } = await params;
  const [po, s] = await Promise.all([getPurchaseOrder(id), getSiteSettings()]);
  if (!po) notFound();
  const sup = po.supplier;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/admin/ordens-compra/${po.id}`} className="link text-sm">← Voltar para {po.code}</Link>
        <PrintButton />
      </div>
      <article className="mx-auto max-w-[210mm] bg-white p-4 sm:p-8 text-[13px] leading-relaxed text-ink shadow-sm print:max-w-none print:p-0 print:shadow-none" data-po-document>
        <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
          <div>
            <Logo className="h-9" alt={s.brandName} />
            <div className="mt-3 space-y-0.5">
              <p className="font-medium">{s.legalName ?? s.brandName}</p>
              {s.cnpj && <p>CNPJ {formatCnpj(s.cnpj)}</p>}
              {s.address && <p>{s.address}</p>}
              {(s.phone || s.email) && <p>{[s.phone, s.email].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-muted">Ordem de compra</p>
            <p className="mt-1 text-3xl font-medium">{po.code}</p>
            <p className="mt-2">Data do pedido: <strong className="font-medium">{d(po.orderedAt)}</strong></p>
            {po.status === "CANCELADA" && <p className="mt-1 font-medium text-danger">CANCELADA</p>}
          </div>
        </header>

        <section className="mt-5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">Fornecedor</p>
            <p className="mt-1 font-medium">{sup.legalName}</p>
            {sup.tradeName && sup.tradeName !== sup.legalName && <p>{sup.tradeName}</p>}
            {sup.cnpj && <p>CNPJ {formatCnpj(sup.cnpj)}</p>}
            {sup.contact && <p>Contato: {sup.contact}</p>}
            {(sup.phone || sup.email) && <p>{[sup.phone, sup.email].filter(Boolean).join(" · ")}</p>}
          </div>
          <div className="sm:text-right print:text-right">
            <p className="text-xs uppercase tracking-widest text-muted">Condições</p>
            <p className="mt-1">Entrega: <strong className="font-medium">{po.promisedAt ? d(po.promisedAt) : "a combinar"}</strong></p>
            <p>Pagamento: {po.paymentTerms ?? "a combinar"}</p>
            {po.supplierRef && <p>Ref. do fornecedor: {po.supplierRef}</p>}
            {po.buyer && <p>Comprador: {po.buyer}</p>}
          </div>
        </section>

        <table className="po-doc-table mt-6 w-full border-collapse text-left" data-keep-table>
          <thead>
            <tr className="border-b border-ink text-[11px] uppercase tracking-wider text-muted">
              <th className="py-2 pr-2 font-normal">#</th><th className="py-2 pr-2 font-normal">Item</th>
              <th className="py-2 pr-2 text-right font-normal">Qtd.</th><th className="py-2 pr-2 text-right font-normal">Valor unit.</th>
              <th className="py-2 pr-2 text-right font-normal">IPI</th><th className="py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {po.detailItems.map((i, k) => (
              <tr key={i.id} className="border-b border-line align-top" style={{ breakInside: "avoid" }}>
                <td className="py-3 pr-2 text-muted">{k + 1}</td>
                <td className="py-3 pr-2">
                  <div className="flex gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.imageUrl && <img src={i.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded border border-line object-contain" />}
                    <div><p className="font-medium">{i.description}</p>{i.notes && <p className="whitespace-pre-line text-muted">{i.notes}</p>}</div>
                  </div>
                </td>
                <td className="whitespace-nowrap py-3 pr-2 text-right" data-label="Qtd.">{fmtQty(i.quantity)} {i.unit}</td>
                <td className="whitespace-nowrap py-3 pr-2 text-right" data-label="Valor unit.">{i.unitCostCents == null ? "—" : formatBRL(i.unitCostCents)}</td>
                <td className="whitespace-nowrap py-3 pr-2 text-right" data-label="IPI">{pctFmt(i.ipiPct)}{i.ipiCents ? <><br /><span className="text-muted">{formatBRL(i.ipiCents)}</span></> : null}</td>
                <td className="whitespace-nowrap py-3 text-right font-medium" data-label="Total">{i.totalCents == null ? "—" : formatBRL(i.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="ml-auto mt-4 w-full max-w-xs" style={{ breakInside: "avoid" }}>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            <dt className="text-muted">Mercadorias</dt><dd className="text-right">{formatBRL(po.goodsCents ?? 0)}</dd>
            <dt className="text-muted">IPI</dt><dd className="text-right">{formatBRL(po.ipiCents ?? 0)}</dd>
            <dt className="border-t border-ink pt-1.5 font-medium">Total</dt><dd className="border-t border-ink pt-1.5 text-right text-base font-medium">{formatBRL(po.totalCents ?? 0)}</dd>
          </dl>
          {po.partialValue && <p className="mt-1 text-right text-xs text-muted">Itens sem valor não estão no total.</p>}
        </section>

        {po.notes && <section className="mt-6" style={{ breakInside: "avoid" }}><p className="text-xs uppercase tracking-widest text-muted">Observações</p><p className="mt-1 whitespace-pre-line">{po.notes}</p></section>}

        <footer className="mt-12 grid grid-cols-2 gap-10 text-center text-xs text-muted" style={{ breakInside: "avoid" }}>
          <div className="border-t border-ink pt-2">{s.legalName ?? s.brandName}</div>
          <div className="border-t border-ink pt-2">De acordo — {sup.tradeName || sup.legalName}</div>
        </footer>
      </article>
    </>
  );
}
