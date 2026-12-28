import type { Metadata } from "next";
import { publicDispatch } from "@/modules/finance/dispatch";
import { getSiteSettings } from "@/modules/companies/site-settings";
import { formatPhone } from "@/modules/clients/rules";
import { formatBRL } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seus documentos", robots: { index: false, follow: false } };

const day = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "a definir");

/** Link enviado ao cliente com a NF e os boletos do pedido (vale 60 dias). */
export default async function DocsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [p, site] = await Promise.all([publicDispatch(token), getSiteSettings()]);
  const wa = site.whatsapp ? site.whatsapp.replace(/\D/g, "") : null;
  return (
    <main className="min-h-screen bg-[#f7f5f0] px-4 py-10">
      <div className="mx-auto max-w-xl">
        <img src="/marca/logo-ombrelar.svg" alt={site.brandName} className="mx-auto mb-8 h-10 w-auto" />
        {!p ? (
          <div className="rounded-lg bg-white p-6 text-center shadow-sm">
            <h1 className="font-sans text-xl font-medium">Link expirado ou inválido</h1>
            <p className="mt-2 text-sm text-muted">Peça um novo envio dos documentos para a nossa equipe{wa ? <> pelo <a className="link" href={`https://wa.me/${wa.startsWith("55") ? wa : `55${wa}`}`}>WhatsApp {formatPhone(site.whatsapp!)}</a></> : ""}.</p>
          </div>
        ) : (
          <div className="rounded-lg bg-white p-6 shadow-sm" data-public-docs>
            <p className="label">Pedido {p.dispatch.sale.code}</p>
            <h1 className="mt-1 font-sans text-xl font-medium">Olá, {p.dispatch.sale.clientName}</h1>
            <p className="mt-1 text-sm text-muted">Aqui estão a nota fiscal{p.docs.some((d) => d.type === "BOLETO") || p.dispatch.sale.receivables.some((r) => r.boletoNumber) ? " e os boletos" : ""} do seu pedido.</p>
            <ul className="mt-5 divide-y divide-line rounded border border-line">
              {p.docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0"><span className="block font-medium">{d.type === "NOTA_FISCAL" ? `Nota fiscal nº ${p.dispatch.sale.invoiceNumber}` : "Boleto"}</span><span className="block truncate text-xs text-muted">{d.fileName}</span></span>
                  <a className="shrink-0 rounded bg-[#112750] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90" href={`/api/documentos/${token}/${d.id}?baixar=1`}>Baixar</a>
                </li>
              ))}
              {!p.docs.length && <li className="px-4 py-3 text-sm text-muted">Nota fiscal nº {p.dispatch.sale.invoiceNumber}. O arquivo será enviado pela nossa equipe.</li>}
            </ul>
            {p.dispatch.sale.receivables.some((r) => r.boletoNumber) && (
              <div className="mt-5">
                <p className="text-sm font-medium">Parcelas em aberto</p>
                <ul className="mt-2 space-y-2">
                  {p.dispatch.sale.receivables.filter((r) => r.boletoNumber).map((r) => (
                    <li key={r.label} className="rounded border border-line p-3 text-sm">
                      <div className="flex justify-between gap-2"><span>{r.label} · vence {day(r.dueDate)}</span><b className="font-medium">{formatBRL(r.amountCents)}</b></div>
                      <p className="mt-1 break-all rounded bg-[#f7f5f0] px-2 py-1.5 font-mono text-xs">{r.boletoNumber}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-6 text-xs text-muted">Dúvidas? {wa ? <a className="link" href={`https://wa.me/${wa.startsWith("55") ? wa : `55${wa}`}`}>Fale com a gente no WhatsApp</a> : "Fale com a nossa equipe"}. Este link vale até {day(p.dispatch.expiresAt)}.</p>
          </div>
        )}
      </div>
    </main>
  );
}
