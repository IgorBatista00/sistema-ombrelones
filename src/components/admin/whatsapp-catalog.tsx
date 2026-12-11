"use client";
import { useState } from "react";

type Item = { id: string; name: string; code: string | null; category: string; categorySlug: string; images: string[]; link: string; description: string };

function Copy({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={`h-9 rounded border px-3 text-xs ${ok ? "border-success text-success" : "border-ink/60 hover:bg-ink hover:text-canvas"}`} data-wa-copy={label}
      onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } setOk(true); setTimeout(() => setOk(false), 1500); }}>
      {ok ? "Copiado ✓" : `Copiar ${label}`}
    </button>
  );
}

export function WhatsappCatalog({ items }: { items: Item[] }) {
  const cats = [...new Map(items.map((i) => [i.categorySlug, i.category])).entries()];
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = items.filter((i) => !cat || i.categorySlug === cat);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {[["", `Todos · ${items.length}`] as const, ...cats.map(([s, n]) => [s, `${n} · ${items.filter((i) => i.categorySlug === s).length}`] as const)].map(([s, l]) => (
          <button key={s || "all"} type="button" onClick={() => setCat(s)} aria-pressed={cat === s} className={`rounded-full border px-3 py-1.5 text-sm ${cat === s ? "border-ink bg-ink text-canvas" : "border-line hover:border-ink"}`}>{l}</button>
        ))}
      </div>
      <ul className="grid gap-3">
        {shown.map((p) => (
          <li key={p.id} className="card p-4" data-wa-item={p.code ?? p.name}>
            <div className="flex gap-4">
              {p.images.length
                ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.images[0]} alt="" loading="lazy" className="h-24 w-24 shrink-0 rounded border border-line object-cover sm:h-32 sm:w-32" />
                : <div className="grid h-24 w-24 shrink-0 place-items-center rounded border border-dashed border-danger/60 p-2 text-center text-[11px] text-danger sm:h-32 sm:w-32">Sem foto: cadastre no produto</div>}
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">{p.category}{p.code ? ` · ${p.code}` : ""}</p>
                <p className="font-medium">{p.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.images.length > 0 && <a href={`/api/admin/whatsapp/imagem/${p.id}`} download className="inline-flex h-9 items-center rounded bg-brand px-3 text-xs text-brand-ink" data-wa-download>Baixar foto principal</a>}
                  <Copy text={p.name} label="nome" />
                  <Copy text={p.description} label="descrição" />
                  <Copy text={p.link} label="link" />
                  {p.code && <Copy text={p.code} label="código" />}
                </div>
                <button type="button" className="mt-2 text-xs text-muted hover:underline" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>{open === p.id ? "Fechar" : `Ver descrição${p.images.length > 1 ? ` e as outras ${p.images.length - 1} foto${p.images.length > 2 ? "s" : ""}` : ""}`}</button>
              </div>
            </div>
            {open === p.id && (
              <div className="mt-3 grid gap-3 border-t border-line pt-3">
                <pre className="whitespace-pre-wrap rounded bg-tint p-3 font-sans text-sm">{p.description}</pre>
                {p.images.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {p.images.slice(1, 10).map((_, i) => (
                      <a key={i} href={`/api/admin/whatsapp/imagem/${p.id}?foto=${i + 1}`} download className="inline-flex h-9 items-center rounded border border-ink/60 px-3 text-xs hover:bg-ink hover:text-canvas">Baixar foto {i + 2}</a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
