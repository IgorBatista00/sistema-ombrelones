import Link from "next/link";
import { requireAdminPage } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { saveSettingAction } from "@/modules/admin/actions";
import { POLICIES } from "@/components/layout/footer";
import { ActionForm } from "@/components/admin/action-form";
import { PageHead } from "@/components/admin/ui";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Badge } from "@/components/ui/misc";
import { isAutomaticShippingConfigured } from "@/modules/integrations/shipping";
import { isEmailConfigured } from "@/modules/integrations/email";
import { isPaymentConfigured } from "@/modules/integrations/payments";

export default async function Settings() {
  const { admin } = await requireAdminPage("SETTINGS");
  const rows = await db.setting.findMany();
  const get = (k: string) => (rows.find((r) => r.key === k)?.value ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const brand = get("brand"), company = get("company"), contact = get("contact"), commercial = get("commercial"), promo = get("promo");
  const integrations = [
    ["Consulta de CNPJ", !!process.env.CNPJ_PROVIDER && !!process.env.CNPJ_API_URL],
    ["Frete automático", isAutomaticShippingConfigured()],
    ["Pagamentos", isPaymentConfigured()],
    ["ERP", false],
    ["E-mail transacional", isEmailConfigured()],
    ["Armazenamento de imagens", false],
  ] as const;
  const F = ({ k, label, v, area }: { k: string; label: string; v?: string; area?: boolean }) => (
    <Field label={label} htmlFor={k}>{area ? <Textarea id={k} name={k} defaultValue={v ?? ""} rows={4} /> : <Input id={k} name={k} defaultValue={v ?? ""} className="h-10" />}</Field>
  );

  return (
    <>
      <PageHead title="Configurações" />
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-6">
          <h2 className="label mb-4">Integrações</h2>
          <ul className="space-y-2 text-sm">{integrations.map(([n, ok]) => <li key={n} className="flex justify-between"><span>{n}</span><Badge tone={ok ? "success" : "warning"}>{ok ? "Configurada" : "Pendente"}</Badge></li>)}</ul>
          <p className="mt-4 text-xs text-muted">Credenciais ficam em variáveis de ambiente (nunca no banco ou no navegador). Consulte o README.</p>
        </section>

        <ActionForm action={saveSettingAction} className="card space-y-4 p-6">
          <input type="hidden" name="key" value="brand" />
          <h2 className="label">Identidade da marca</h2>
          <F k="name" label="Nome da marca" v={brand.name} />
          <p className="text-xs text-muted">Cores e tipografia: tokens em src/app/globals.css (substituir pela identidade definitiva).</p>
        </ActionForm>

        <ActionForm action={saveSettingAction} className="card space-y-4 p-6">
          <input type="hidden" name="key" value="company" />
          <h2 className="label">Dados empresariais (rodapé e "Sobre nós")</h2>
          <F k="legalName" label="Razão social" v={company.legalName} />
          <F k="cnpj" label="CNPJ" v={company.cnpj} />
          <F k="address" label="Endereço" v={company.address} />
          <F k="about" label="Texto institucional (Sobre nós)" v={company.about} area />
        </ActionForm>

        <ActionForm action={saveSettingAction} className="card space-y-4 p-6">
          <input type="hidden" name="key" value="contact" />
          <h2 className="label">Canais de contato</h2>
          <F k="email" label="E-mail comercial" v={contact.email} />
          <F k="phone" label="Telefone" v={contact.phone} />
          <F k="whatsapp" label="WhatsApp (somente dígitos, com DDI)" v={contact.whatsapp} />
          <F k="businessHours" label="Horário de atendimento" v={contact.businessHours} />
          <F k="instagram" label="Instagram (@usuário ou link do perfil)" v={contact.instagram} />
          <p className="text-xs text-muted">WhatsApp e Instagram aparecem como botões flutuantes em todas as páginas da loja e no menu “Atendimento” do topo.</p>
        </ActionForm>

        <ActionForm action={saveSettingAction} className="card space-y-4 p-6">
          <input type="hidden" name="key" value="promo" />
          <h2 className="label">Promoção em destaque (topo do site)</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={promo.active !== "off"} /> Mostrar a faixa do topo e o destaque no menu</label>
          <F k="barText" label="Texto da faixa do topo" v={promo.barText} />
          <F k="barLink" label="Link da faixa (ex.: /produtos ou /categorias/ombrelones-centrais)" v={promo.barLink} />
          <div className="grid gap-4 sm:grid-cols-2">
            <F k="navLabel" label="Botão em destaque no menu (até 30 letras)" v={promo.navLabel} />
            <F k="navLink" label="Link do botão" v={promo.navLink} />
          </div>
          <p className="text-xs text-muted">Em branco, o site mostra o desconto por quantidade, que já funciona: com 3 ou mais itens no carrinho (de qualquer produto), cada item sai pelo preço de volume. Use para campanhas reais, como “Black Friday”, apontando para a categoria ou página da oferta.</p>
        </ActionForm>

        <ActionForm action={saveSettingAction} className="card space-y-4 p-6">
          <input type="hidden" name="key" value="commercial" />
          <h2 className="label">Condições comerciais e pagamento</h2>
          <div className="flex flex-wrap gap-4 text-sm">
            {[["PIX", "Pix"], ["BOLETO", "Boleto"], ["CREDIT_CARD", "Cartão"]].map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={`method_${k}`} defaultChecked={commercial.enabledMethods?.includes(k)} /> {l}</label>)}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Reserva Pix (min)" htmlFor="res_PIX"><Input id="res_PIX" name="res_PIX" type="number" min={1} defaultValue={commercial.reservationMinutes?.PIX ?? 60} className="h-10" /></Field>
            <Field label="Reserva boleto (min)" htmlFor="res_BOLETO"><Input id="res_BOLETO" name="res_BOLETO" type="number" min={1} defaultValue={commercial.reservationMinutes?.BOLETO ?? 4320} className="h-10" /></Field>
            <Field label="Reserva cartão (min)" htmlFor="res_CREDIT_CARD"><Input id="res_CREDIT_CARD" name="res_CREDIT_CARD" type="number" min={1} defaultValue={commercial.reservationMinutes?.CREDIT_CARD ?? 30} className="h-10" /></Field>
            <Field label="Reserva p/ cotação (h)" htmlFor="quoteReservationHours"><Input id="quoteReservationHours" name="quoteReservationHours" type="number" min={1} defaultValue={commercial.quoteReservationHours ?? 72} className="h-10" /></Field>
            <Field label="Vencimento boleto (dias)" htmlFor="boletoDueDays"><Input id="boletoDueDays" name="boletoDueDays" type="number" min={1} defaultValue={commercial.boletoDueDays ?? 3} className="h-10" /></Field>
            <Field label="Parcelas máx. cartão" htmlFor="maxInstallments"><Input id="maxInstallments" name="maxInstallments" type="number" min={1} max={12} defaultValue={commercial.maxInstallments ?? 1} className="h-10" /></Field>
          </div>
          <div className="border-t border-line pt-4">
            <p className="mb-3 text-sm font-medium">Como aparece para o cliente (página do produto e carrinho)</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Desconto no Pix (%)" htmlFor="pixDiscountPct"><Input id="pixDiscountPct" name="pixDiscountPct" inputMode="decimal" defaultValue={commercial.pixDiscountPct ?? 0} className="h-10" /></Field>
              <Field label="Parcela mínima (R$)" htmlFor="minInstallment"><Input id="minInstallment" name="minInstallment" inputMode="decimal" defaultValue={commercial.minInstallmentCents ? (commercial.minInstallmentCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="Ex.: 50,00" className="h-10" /></Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="interestFree" defaultChecked={!!commercial.interestFree} /> Parcelas sem juros</label>
            </div>
            <p className="mt-2 text-xs text-muted">Só aparece na loja o que estiver marcado acima: Pix (com o desconto, se houver), cartão em até “Parcelas máx. cartão” respeitando a parcela mínima, e boleto. Só marque “sem juros” e o desconto no Pix se o comercial for honrar essas condições ao cobrar o pedido.</p>
          </div>
          <p className="text-xs text-muted">Taxas e juros de parcelamento são definidos no contrato com o gateway (PENDENTE de homologação).</p>
        </ActionForm>

        {POLICIES.map((p) => (
          <ActionForm key={p.slug} action={saveSettingAction} className="card space-y-4 p-6">
            <input type="hidden" name="key" value={`page:${p.slug}`} />
            <h2 className="label">{p.label}</h2>
            <Textarea name="body" rows={6} defaultValue={(get(`page:${p.slug}`) as { body?: string }).body ?? ""} placeholder="Texto aprovado pelo jurídico. Parágrafos separados por linha em branco." aria-label={p.label} />
          </ActionForm>
        ))}

        {admin.permissions.includes("ADMIN_USERS") && (
          <section className="card p-6 text-sm">
            <h2 className="label mb-2">Usuários e níveis de acesso</h2>
            <p className="text-muted">Criação de usuários, níveis (Adm, Comercial, Expedição, Financeiro) e senhas ficam em <Link href="/admin/usuarios" className="link">Usuários</Link>.</p>
          </section>
        )}
      </div>
    </>
  );
}
