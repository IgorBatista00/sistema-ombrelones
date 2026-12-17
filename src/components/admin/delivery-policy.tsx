"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveDeliveryPolicyAction } from "@/modules/admin/delivery-actions";
import { WEEKDAYS, type DeliveryPolicy } from "@/modules/deliveries/rules";

/** Regra de entrega: envio automático no próximo dia de entrega, dias da semana e horário do envio. */
export function DeliveryPolicyCard({ policy, nextLabel }: { policy: DeliveryPolicy; nextLabel: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(policy);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggleDay = (d: number) => setF((s) => ({ ...s, days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d].sort() }));
  const days = policy.days.length === 7 ? "todos os dias" : policy.days.map((d) => WEEKDAYS[d]).join(", ");
  return (
    <section className="card mb-4 p-4" data-delivery-policy>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="font-medium">{policy.auto ? "Envio automático ligado" : "Envio automático desligado"}</p>
          <p className="text-xs text-muted">{policy.auto
            ? `Pedido fechado entra no envio do dia seguinte, ${policy.from}–${policy.to} (${days}). Se não for entregue, passa sozinho para o próximo envio. Próximo envio: ${nextLabel}.`
            : "Pedidos fechados entram em “A agendar” e a data é definida à mão."}</p>
        </div>
        <button type="button" className="h-9 rounded border border-line px-3 text-sm hover:bg-ink/5" onClick={() => { setOpen((o) => !o); setF(policy); setMsg(null); }} data-policy-edit>{open ? "Fechar" : "Configurar"}</button>
      </div>
      {open && (
        <div className="mt-4 grid gap-4 border-t border-line pt-4 text-sm md:grid-cols-[auto_1fr_auto] md:items-end">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={f.auto} onChange={(e) => setF((s) => ({ ...s, auto: e.target.checked }))} data-policy-auto />Envio automático no dia seguinte ao fechamento</label>
          <fieldset><legend className="mb-1 text-xs text-muted">Dias de entrega</legend>
            <div className="flex flex-wrap gap-1.5">{WEEKDAYS.map((l, d) => (
              <button key={d} type="button" aria-pressed={f.days.includes(d)} onClick={() => toggleDay(d)} className={`h-9 min-w-11 rounded border px-2 ${f.days.includes(d) ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink"}`}>{l}</button>
            ))}</div>
          </fieldset>
          <div className="flex items-end gap-2">
            <label className="text-xs text-muted">Das<input type="time" className="mt-1 block h-9 rounded border border-line px-2 text-ink" value={f.from} onChange={(e) => setF((s) => ({ ...s, from: e.target.value }))} aria-label="Início do envio" /></label>
            <label className="text-xs text-muted">Até<input type="time" className="mt-1 block h-9 rounded border border-line px-2 text-ink" value={f.to} onChange={(e) => setF((s) => ({ ...s, to: e.target.value }))} aria-label="Fim do envio" /></label>
            <button type="button" className="h-9 rounded bg-accent px-4 text-accent-ink" disabled={pending} data-policy-save
              onClick={() => start(async () => { setMsg(null); const r = await saveDeliveryPolicyAction(f); if (!r.ok) return setMsg({ ok: false, text: r.error }); setMsg({ ok: true, text: "Regra salva." }); setOpen(false); router.refresh(); })}>{pending ? "Salvando…" : "Salvar"}</button>
          </div>
          {msg && <p className={`text-xs md:col-span-3 ${msg.ok ? "text-success" : "text-danger"}`} role="status">{msg.text}</p>}
          <p className="text-xs text-muted md:col-span-3">Agendamentos combinados com o cliente mantêm a data e o horário escolhidos e não são movidos automaticamente; se passarem da data sem entrega, aparecem como atrasados.</p>
        </div>
      )}
    </section>
  );
}
