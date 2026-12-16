"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deleteBannerAction, reorderBannersAction, saveBannerAction } from "@/modules/admin/banner-actions";
import { appendFiles } from "@/lib/upload-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";
import type { BannerRow } from "@/modules/marketing/banners";

type Draft = { imageUrl: string; mobileImageUrl: string; alt: string; href: string; isActive: boolean };
const empty: Draft = { imageUrl: "", mobileImageUrl: "", alt: "", href: "", isActive: true };

async function upload(f: File): Promise<string> {
  const fd = new FormData(); await appendFiles(fd, [f], "image");
  const res = await fetch("/api/admin/uploads", { method: "POST", body: fd }); const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message ?? "Erro ao enviar a imagem.");
  return json.data[0].url as string;
}

/** Cadastro dos banners do carrossel da página inicial. */
export function BannersManager({ banners }: { banners: BannerRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; d: Draft } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () => editing && start(async () => {
    const r = await saveBannerAction(editing.id, { ...editing.d, mobileImageUrl: editing.d.mobileImageUrl || null });
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setEditing(null); setMsg({ ok: true, text: "Banner salvo. Já aparece na página inicial." }); router.refresh();
  });
  const remove = (b: BannerRow) => { if (!confirm(`Remover o banner “${b.alt}”?`)) return; start(async () => { const r = await deleteBannerAction(b.id); setMsg(r.ok ? { ok: true, text: "Banner removido." } : { ok: false, text: r.error }); router.refresh(); }); };
  const move = (i: number, d: -1 | 1) => { const ids = banners.map((b) => b.id); const j = i + d; [ids[i], ids[j]] = [ids[j], ids[i]]; start(async () => { await reorderBannersAction(ids); router.refresh(); }); };
  const toggle = (b: BannerRow) => start(async () => { await saveBannerAction(b.id, { imageUrl: b.imageUrl, mobileImageUrl: b.mobileImageUrl, alt: b.alt, href: b.href, isActive: !b.isActive }); router.refresh(); });

  return (
    <div className="space-y-5" data-banners>
      {msg && <Notice tone={msg.ok ? "success" : "danger"}>{msg.text}</Notice>}
      {!editing && <Button type="button" className="h-10 px-5" onClick={() => { setMsg(null); setEditing({ id: null, d: { ...empty } }); }} data-banner-new>+ Novo banner</Button>}

      {editing && (
        <section className="card space-y-4 p-5" data-banner-form>
          <h2 className="font-sans text-base font-medium">{editing.id ? "Editar banner" : "Novo banner"}</h2>
          <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
            <ImageSlot label="Imagem para computador *" hint="1920 × 640 px (proporção 3:1). JPG ou WebP." ratio="aspect-[3/1]" url={editing.d.imageUrl} onChange={(u) => setEditing((e) => e && { ...e, d: { ...e.d, imageUrl: u } })} onError={(t) => setMsg({ ok: false, text: t })} />
            <ImageSlot label="Imagem para celular" hint="900 × 1100 px. Opcional: sem ela, o celular usa a do computador." ratio="aspect-[9/11]" url={editing.d.mobileImageUrl} onChange={(u) => setEditing((e) => e && { ...e, d: { ...e.d, mobileImageUrl: u } })} onError={(t) => setMsg({ ok: false, text: t })} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Descrição do banner *" htmlFor="bn-alt" hint="O que aparece na imagem. Lida por leitores de tela e pelo Google."><Input id="bn-alt" className="h-10" maxLength={160} value={editing.d.alt} onChange={(e) => setEditing((x) => x && { ...x, d: { ...x.d, alt: e.target.value } })} placeholder="Ex.: Ombrelones laterais Elos 3,50 m com manivela" /></Field>
            <Field label="Link ao clicar" htmlFor="bn-href" hint="Página do site (ex.: /categorias/ombrelones-laterais) ou https://"><Input id="bn-href" className="h-10" maxLength={300} value={editing.d.href} onChange={(e) => setEditing((x) => x && { ...x, d: { ...x.d, href: e.target.value } })} placeholder="/produtos" /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.d.isActive} onChange={(e) => setEditing((x) => x && { ...x, d: { ...x.d, isActive: e.target.checked } })} /> Mostrar no site</label>
          <div className="flex justify-end gap-2">
            <button type="button" className="h-10 rounded px-4 text-sm hover:bg-ink/5" onClick={() => setEditing(null)}>Cancelar</button>
            <Button type="button" className="h-10 px-5" disabled={pending || !editing.d.imageUrl || editing.d.alt.trim().length < 3} onClick={save}>{pending ? "Salvando…" : "Salvar banner"}</Button>
          </div>
        </section>
      )}

      {banners.length === 0 && !editing && (
        <p className="card p-8 text-center text-sm text-muted">Nenhum banner cadastrado. Enquanto isso, o carrossel da página inicial mostra automaticamente os produtos marcados como “Destaque” que têm foto e preço.</p>
      )}
      <ol className="space-y-3">
        {banners.map((b, i) => (
          <li key={b.id} className={`card flex flex-col gap-4 p-4 sm:flex-row sm:items-center ${b.isActive ? "" : "opacity-60"}`} data-banner-row>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.imageUrl} alt="" className="aspect-[3/1] w-full rounded border border-line object-cover sm:w-72" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">{i + 1}. {b.alt}</p>
              <p className="text-muted">{b.href ? `Leva para ${b.href}` : "Sem link"} · {b.mobileImageUrl ? "com imagem de celular" : "sem imagem de celular"}</p>
              <p className={b.isActive ? "text-success" : "text-muted"}>{b.isActive ? "No ar" : "Oculto"}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" disabled={i === 0 || pending} onClick={() => move(i, -1)} className="h-9 rounded border border-line px-3 disabled:opacity-30" aria-label="Subir">↑</button>
              <button type="button" disabled={i === banners.length - 1 || pending} onClick={() => move(i, 1)} className="h-9 rounded border border-line px-3 disabled:opacity-30" aria-label="Descer">↓</button>
              <button type="button" onClick={() => toggle(b)} className="h-9 rounded border border-line px-3">{b.isActive ? "Ocultar" : "Mostrar"}</button>
              <button type="button" onClick={() => { setMsg(null); setEditing({ id: b.id, d: { imageUrl: b.imageUrl, mobileImageUrl: b.mobileImageUrl ?? "", alt: b.alt, href: b.href ?? "", isActive: b.isActive } }); }} className="h-9 rounded border border-line px-3">Editar</button>
              <button type="button" onClick={() => remove(b)} className="h-9 rounded px-3 text-danger">Remover</button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ImageSlot({ label, hint, ratio, url, onChange, onError }: { label: string; hint: string; ratio: string; url: string; onChange: (u: string) => void; onError: (t: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const send = async (f?: File) => {
    if (!f) return; setBusy(true);
    try { onChange(await upload(f)); } catch (e) { onError(e instanceof Error ? e.message : "Erro ao enviar a imagem."); } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <div>
      <p className="mb-1 text-sm">{label}</p>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => send(e.target.files?.[0])} />
      <button type="button" onClick={() => ref.current?.click()} className={`relative flex w-full items-center justify-center overflow-hidden rounded border border-dashed border-ink/30 bg-ink/[0.02] text-sm text-muted hover:border-ink ${ratio}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span>{busy ? "Enviando…" : "+ Enviar imagem"}</span>}
        {url && busy && <span className="absolute inset-0 grid place-items-center bg-white/70">Enviando…</span>}
      </button>
      <p className="mt-1 text-xs text-muted">{hint}{url && <> · <button type="button" className="link" onClick={() => onChange("")}>Remover</button></>}</p>
    </div>
  );
}
