/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { formatBRL } from "@/lib/money";
import { PageHead } from "@/components/admin/ui";

export const metadata = { title: "Compra" };
const pct = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const brD = (d: Date, utc = false) => d.toLocaleDateString("pt-BR", { timeZone: utc ? "UTC" : "America/Sao_Paulo" });

export default async function PurchaseDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("STOCK");
  const { id } = await params;
  const p = await db.purchase.findUnique({ where: { id }, include: { items: true } });
  if (!p) notFound();
  const [supplier, variants, history] = await Promise.all([
    db.supplier.findUnique({ where: { id: p.supplierId }, select: { legalName: true, tradeName: true, cnpj: true } }),
    db.productVariant.findMany({ where: { id: { in: p.items.map((i) => i.variantId) } }, select: { id: true, sku: true, name: true, product: { select: { name: true, images: { orderBy: { position: "asc" }, take: 1, select: { url: true } } } } } }),
    db.auditLog.findMany({ where: { entity: "Purchase", entityId: id }, orderBy: { createdAt: "desc" }, take: 20, select: { action: true, createdAt: true, actorId: true } }),
  ]);
  const users = await db.user.findMany({ where: { id: { in: [...new Set([p.createdById, ...history.map((h) => h.actorId)].filter(Boolean) as string[])] } }, select: { id: true, name: true } });
  const who = (uid: string | null) => users.find((u) => u.id === uid)?.name ?? "—";
  const v = new Map(variants.map((x) => [x.id, x]));
  const goods = p.items.reduce((a, i) => a + i.unitCostCents * i.quantity, 0);
  const ipi = p.items.reduce((a, i) => a + Math.round((i.unitCostCents * i.ipiBps) / 10_000) * i.quantity, 0);
  return (
    <>
      <PageHead title={`Compra · NF ${p.invoiceNumber}`} subtitle={`${supplier?.tradeName ?? supplier?.legalName ?? "Fornecedor"} · emissão ${brD(p.issuedAt, true)}`}
        action={<div className="flex gap-2"><Link href="/admin/estoque/compras" className="inline-flex h-10 items-center rounded border border-line px-4 text-sm hover:bg-ink/5">Voltar</Link>
          <Link href={`/admin/estoque/compras/${p.id}/editar`} className="inline-flex h-10 items-center rounded bg-accent px-5 text-sm text-accent-ink" data-edit-purchase>Alterar</Link></div>} />
      <div className="kpis mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[["Mercadoria", formatBRL(goods)], ["IPI", formatBRL(ipi)], ["Frete", formatBRL(p.freightCents)], ["Outras despesas", formatBRL(p.otherCents)], ["Total da nota", formatBRL(p.totalCents)]].map(([l, val]) => (
          <div key={l} className="card p-4"><p className="label">{l}</p><p className={`mt-1 text-lg ${l === "Total da nota" ? "font-semibold" : "font-medium"}`}>{val}</p></div>
        ))}
      </div>
      <div className="card mb-4 grid gap-3 p-4 text-sm sm:grid-cols-3">
        <p><span className="text-muted">Fornecedor: </span>{supplier?.legalName ?? "—"}{supplier?.cnpj ? ` · ${supplier.cnpj}` : ""}</p>
        <p><span className="text-muted">Lançada em: </span>{brD(p.createdAt)} por {who(p.createdById)}</p>
        <p><span className="text-muted">Itens / unidades: </span>{p.items.length} / {p.items.reduce((a, i) => a + i.quantity, 0)}</p>
        {p.notes && <p className="sm:col-span-3"><span className="text-muted">Observações: </span>{p.notes}</p>}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm" data-purchase-items>
          <thead className="border-b border-line text-[11px] uppercase tracking-label text-muted"><tr>{["Produto", "Qtd.", "Custo unit.", "IPI", "Frete rateado", "Custo final unit.", "Total da linha", "Médio antes → depois"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {p.items.map((i) => { const x = v.get(i.variantId); return (
              <tr key={i.id}>
                <td className="min-w-64 px-3 py-2"><div className="flex items-center gap-3">
                  <span className="block h-10 w-10 shrink-0 overflow-hidden rounded border border-line bg-white">{x?.product.images[0] && <img src={x.product.images[0].url} alt="" className="h-full w-full object-contain" />}</span>
                  <span><Link href={`/admin/estoque/${i.variantId}`} className="font-medium hover:underline">{x?.product.name ?? "Produto removido"}</Link><span className="block text-xs text-muted">{x?.sku}{x?.name ? ` · ${x.name}` : ""}</span></span></div></td>
                <td className="px-3 py-2">{i.quantity}</td>
                <td className="whitespace-nowrap px-3 py-2">{formatBRL(i.unitCostCents)}</td>
                <td className="whitespace-nowrap px-3 py-2">{pct(i.ipiBps)}</td>
                <td className="whitespace-nowrap px-3 py-2">{formatBRL(i.allocatedCents)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-medium">{formatBRL(i.unitTotalCents)}</td>
                <td className="whitespace-nowrap px-3 py-2">{formatBRL(i.unitTotalCents * i.quantity)}</td>
                <td className="whitespace-nowrap px-3 py-2">{i.avgBeforeCents == null ? "—" : formatBRL(i.avgBeforeCents)} → <b className="font-medium">{formatBRL(i.avgAfterCents)}</b><span className="block text-xs text-muted">saldo antes: {i.stockBefore} un.</span></td>
              </tr>); })}
          </tbody>
        </table>
      </div>
      {history.length > 1 && <div className="mt-4 text-xs text-muted"><p className="label mb-1">Histórico</p>{history.map((h, n) => <p key={n}>{brD(h.createdAt)} · {h.action === "stock.purchase" ? "lançada" : "alterada"} por {who(h.actorId)}</p>)}</div>}
    </>
  );
}
