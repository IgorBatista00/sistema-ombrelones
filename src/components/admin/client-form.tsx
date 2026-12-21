"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { lookupClientCnpjAction, saveClientAction } from "@/modules/admin/client-actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
const KEYS = ["codigo", "tipo", "nome", "nome_fantasia", "cnpj", "cpf", "inscricao_estadual", "contato", "celular", "telefone", "email", "endereco", "bairro", "cidade", "uf", "cep", "endereco_entrega", "aniversario", "observacoes"] as const;
type K = (typeof KEYS)[number];
export type ClientFormValues = Partial<Record<K, string>>;
const empty = (): Record<K, string> => Object.fromEntries(KEYS.map((k) => [k, k === "tipo" ? "PJ" : ""])) as Record<K, string>;

const maskCnpj = (v: string) => v.replace(/\D/g, "").slice(0, 14).replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
const maskCpf = (v: string) => v.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
const maskCep = (v: string) => v.replace(/\D/g, "").slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2");
const maskPhone = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3") : d.length > 6 ? d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3") : d.length > 2 ? d.replace(/(\d{2})(\d+)/, "($1) $2") : d; };

/** Botão "Novo cliente" (sem id) ou "Editar" (com id + valores) — abre o formulário de cadastro. */
export type SellerOpt = { id: string; name: string };
export function ClientFormButton({ id, initial, label, variant = "primary", sellers, ownerId }: { id?: string; initial?: ClientFormValues; label?: string; variant?: "primary" | "link"; sellers?: SellerOpt[]; ownerId?: string | null }) {
  const [owner, setOwner] = useState(ownerId ?? "");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Record<K, string>>(empty);
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const edit = !!id;

  const openForm = () => { setOwner(ownerId ?? ""); setF({ ...empty(), ...Object.fromEntries(Object.entries(initial ?? {}).map(([k, v]) => [k, v ?? ""])) }); setMsg(null); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const set = (k: K, mask?: (v: string) => string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { const v = e.target.value; setF((s) => ({ ...s, [k]: mask ? mask(v) : v })); };
  const pj = f.tipo !== "PF";

  const lookup = () => start(async () => {
    setMsg(null);
    const r = await lookupClientCnpjAction(f.cnpj);
    if (!r.ok) { setMsg({ tone: "danger", text: r.error }); return; }
    setF((s) => {
      const n = { ...s };
      for (const [k, v] of Object.entries(r.data)) if (v) n[k as K] = k === "cep" ? maskCep(v) : k === "telefone" ? maskPhone(v) : v;
      return n;
    });
    setMsg({ tone: "success", text: "Dados preenchidos pela Receita. Confira e complete contato e celular." });
  });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setMsg(null);
      const payload = { ...f, ...(pj ? { cpf: "" } : { cnpj: "", nome_fantasia: "" }) };
      const r = await saveClientAction(id ?? null, payload, sellers ? owner || null : undefined);
      if (!r.ok) { setMsg({ tone: "danger", text: r.error }); return; }
      router.refresh();
      setOpen(false);
    });
  };

  return (
    <>
      {variant === "link"
        ? <button type="button" className="text-xs text-ink hover:underline" onClick={openForm} data-edit-client>{label ?? "Editar"}</button>
        : <Button className="h-10 px-5" onClick={openForm} data-new-client>{label ?? "+ Novo cliente"}</Button>}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={edit ? "Editar cliente" : "Novo cliente"} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <form onSubmit={save} className="card flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-b-none text-left sm:rounded-b-lg" data-client-form>
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-sans text-lg font-medium">{edit ? "Editar cliente" : "Novo cliente"}</h2>
                <p className="mt-1 text-sm text-muted">{edit ? "Campos apagados ficam em branco no cadastro." : "Fica disponível no “Cliente cadastrado” dos orçamentos. Não cria login no site."}</p>
              </div>
              <button type="button" aria-label="Fechar" className="-mr-2 p-2 text-xl leading-none text-muted hover:text-ink" onClick={() => setOpen(false)}>×</button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              <fieldset>
                <legend className="mb-3 text-sm font-medium">Identificação</legend>
                <div className="mb-4 inline-flex rounded border border-line p-0.5 text-sm" role="radiogroup" aria-label="Tipo de cliente">
                  {([["PJ", "Empresa (CNPJ)"], ["PF", "Pessoa física (CPF)"]] as const).map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={f.tipo === v} onClick={() => setF((s) => ({ ...s, tipo: v }))}
                      className={`rounded px-3 py-1.5 ${f.tipo === v ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{l}</button>
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {pj ? (
                    <Field label="CNPJ" htmlFor="cf-cnpj" hint="Clique em Buscar para puxar razão social e endereço.">
                      <div className="flex gap-2">
                        <Input id="cf-cnpj" className="h-10" inputMode="numeric" value={f.cnpj} onChange={set("cnpj", maskCnpj)} placeholder="00.000.000/0000-00" />
                        <Button type="button" variant="secondary" className="h-10 shrink-0 px-3 text-sm" disabled={pending || f.cnpj.replace(/\D/g, "").length < 14} onClick={lookup} data-client-lookup>Buscar</Button>
                      </div>
                    </Field>
                  ) : (
                    <Field label="CPF" htmlFor="cf-cpf"><Input id="cf-cpf" className="h-10" inputMode="numeric" value={f.cpf} onChange={set("cpf", maskCpf)} placeholder="000.000.000-00" /></Field>
                  )}
                  <Field label="Código" htmlFor="cf-code" hint={edit ? undefined : "Em branco: numeração automática."}><Input id="cf-code" className="h-10" value={f.codigo} onChange={set("codigo")} maxLength={30} /></Field>
                  <Field label={pj ? "Razão social *" : "Nome completo *"} htmlFor="cf-name"><Input id="cf-name" className="h-10" value={f.nome} onChange={set("nome")} maxLength={200} required minLength={2} /></Field>
                  {pj && <Field label="Nome fantasia" htmlFor="cf-trade"><Input id="cf-trade" className="h-10" value={f.nome_fantasia} onChange={set("nome_fantasia")} maxLength={200} /></Field>}
                  <Field label="Inscrição estadual" htmlFor="cf-ie"><Input id="cf-ie" className="h-10" value={f.inscricao_estadual} onChange={set("inscricao_estadual")} maxLength={30} placeholder="ou ISENTO" /></Field>
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-3 text-sm font-medium">Contato</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Pessoa de contato" htmlFor="cf-contact"><Input id="cf-contact" className="h-10" value={f.contato} onChange={set("contato")} maxLength={120} /></Field>
                  <Field label="Celular / WhatsApp" htmlFor="cf-mobile"><Input id="cf-mobile" className="h-10" inputMode="tel" value={f.celular} onChange={set("celular", maskPhone)} placeholder="(00) 00000-0000" /></Field>
                  <Field label="Telefone" htmlFor="cf-phone"><Input id="cf-phone" className="h-10" inputMode="tel" value={f.telefone} onChange={set("telefone", maskPhone)} placeholder="(00) 0000-0000" /></Field>
                  <Field label="E-mail" htmlFor="cf-email"><Input id="cf-email" type="email" className="h-10" value={f.email} onChange={set("email")} maxLength={160} /></Field>
                  <Field label="Aniversário (dia/mês)" htmlFor="cf-bday"><Input id="cf-bday" className="h-10" value={f.aniversario} onChange={set("aniversario")} placeholder="25/03" maxLength={10} /></Field>
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-3 text-sm font-medium">Endereço</legend>
                <div className="grid gap-4 sm:grid-cols-6">
                  <div className="sm:col-span-2"><Field label="CEP" htmlFor="cf-cep"><Input id="cf-cep" className="h-10" inputMode="numeric" value={f.cep} onChange={set("cep", maskCep)} placeholder="00000-000" /></Field></div>
                  <div className="sm:col-span-4"><Field label="Rua, número e complemento" htmlFor="cf-street"><Input id="cf-street" className="h-10" value={f.endereco} onChange={set("endereco")} maxLength={200} /></Field></div>
                  <div className="sm:col-span-2"><Field label="Bairro" htmlFor="cf-district"><Input id="cf-district" className="h-10" value={f.bairro} onChange={set("bairro")} maxLength={120} /></Field></div>
                  <div className="sm:col-span-3"><Field label="Cidade" htmlFor="cf-city"><Input id="cf-city" className="h-10" value={f.cidade} onChange={set("cidade")} maxLength={120} /></Field></div>
                  <div className="sm:col-span-1"><Field label="UF" htmlFor="cf-uf"><Select id="cf-uf" className="h-10" value={f.uf} onChange={set("uf")}><option value="">—</option>{UFS.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field></div>
                  <div className="sm:col-span-6"><Field label="Endereço de entrega (se for diferente)" htmlFor="cf-delivery"><Input id="cf-delivery" className="h-10" value={f.endereco_entrega} onChange={set("endereco_entrega")} maxLength={300} /></Field></div>
                </div>
              </fieldset>

              {sellers && <Field label="Vendedor responsável" htmlFor="cf-owner" hint="O usuário Comercial só vê os clientes dos quais é responsável.">
                <Select id="cf-owner" className="h-10" value={owner} onChange={(e) => setOwner(e.target.value)} data-client-owner><option value="">{edit ? "— sem responsável —" : "Eu mesmo"}</option>{sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
              <Field label="Observações internas" htmlFor="cf-notes"><Textarea id="cf-notes" value={f.observacoes} onChange={set("observacoes")} maxLength={2000} rows={3} /></Field>
              {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            </div>

            <div className="flex justify-end gap-2 border-t border-line px-5 py-3 sm:px-6">
              <Button type="button" variant="ghost" className="h-10" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="h-10 px-5" disabled={pending || f.nome.trim().length < 2} data-client-save>{pending ? "Salvando…" : edit ? "Salvar alterações" : "Cadastrar cliente"}</Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
