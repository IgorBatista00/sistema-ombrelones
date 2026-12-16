"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { termForms } from "@/modules/catalog/search";

/**
 * Busca em todas as listas de seleção do site.
 *
 * Em vez de trocar cada <select> por outro componente, este módulo "liga" a busca a todos os <select>
 * da página: ao clicar (ou tocar, ou apertar Enter/seta/uma letra) abre um painel com campo de busca
 * e a lista filtrada pelo que se digita (sem acento, sem maiúsculas, todas as palavras).
 * Ao escolher, o valor volta para o próprio <select> (evento change), então formulários, filtros
 * e telas React continuam funcionando sem mudança. Listas curtas fixas (Sim/Não…) seguem nativas.
 */

/** Listas que vêm do cadastro (crescem com o tempo): ganham busca mesmo com poucas opções. */
const DYNAMIC = /(produto|fornecedor|categoria|markup|cliente|\bcor\b|cores|vendedor|transportad|usu[aá]rio|favorecido|perfil|custo|varia[cç][aã]o|sku)/i;
/** Listas fixas do sistema (ordenação, tipo, situação…): só ganham busca se forem longas. */
const FIXED = /(ordenar|ordem|\btipo\b|situa[cç][aã]o|status|modo|pre[cç]o|libera[cç][aã]o|envio|frete|unidade|abertura|forma|dimens|disponib|mover|alterar|pend[eê]ncia|comercial|financeiro|log[ií]stico)/i;
const MIN_OPTIONS = 7;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Opt = { value: string; label: string; group: string | null; disabled: boolean; placeholder: boolean };

/** Nome da lista: rótulo (sem o texto das opções), aria-label, name/id e a primeira opção ("Selecione o produto"). */
function describe(sel: HTMLSelectElement) {
  const lab = sel.labels?.[0];
  const label = lab ? [...lab.childNodes].filter((n) => !(n instanceof HTMLSelectElement) && !(n instanceof Element && n.querySelector("select"))).map((n) => n.textContent ?? "").join(" ") : "";
  return [sel.getAttribute("aria-label") ?? "", label, sel.name, sel.id, sel.options[0]?.value === "" ? sel.options[0].text : ""].join(" ");
}

/** Decide se a lista ganha busca: dinâmica (produtos, fornecedores, categorias…) ou longa. */
export function wantsSearch(sel: HTMLSelectElement) {
  if (sel.multiple || sel.dataset.noSearch != null) return false;
  if (sel.dataset.search != null) return true;
  const real = [...sel.options].filter((o) => o.value !== "").length;
  if (real >= MIN_OPTIONS) return true;
  const d = describe(sel);
  return real >= 2 && DYNAMIC.test(d) && !FIXED.test(d.replace(/categoria do pedido/i, "categoria"));
}

function readOptions(sel: HTMLSelectElement): Opt[] {
  return [...sel.options].map((o) => ({
    value: o.value, label: o.text.trim(), disabled: o.disabled,
    group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : null,
    placeholder: o.value === "" && o.index === 0,
  }));
}

function choose(sel: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  setter?.call(sel, value);
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

export function SearchableSelects() {
  const path = usePathname();
  const [sel, setSel] = useState<HTMLSelectElement | null>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [mobile, setMobile] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const open = useCallback((s: HTMLSelectElement, initial = "") => {
    if (s.disabled) return;
    setSel(s); setQ(initial); setActive(0); setRect(s.getBoundingClientRect()); setMobile(window.innerWidth < 768);
  }, []);
  const close = useCallback((refocus = true) => { setSel((s) => { if (s && refocus) s.focus({ preventScroll: true }); return null; }); }, []);

  // marca os <select> que ganham busca (o próprio clique passa para o painel)
  useEffect(() => {
    const mark = () => document.querySelectorAll<HTMLSelectElement>("select").forEach((s) => {
      const on = wantsSearch(s);
      if (on && s.dataset.searchable !== "1") s.dataset.searchable = "1";
      if (!on && s.dataset.searchable === "1") delete s.dataset.searchable;
    });
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [path]);

  // abrir: clique/toque (o select fica sem cliques diretos via CSS) e teclado
  useEffect(() => {
    const hit = (x: number, y: number) => [...document.querySelectorAll<HTMLSelectElement>("select[data-searchable='1']")].find((s) => {
      const r = s.getBoundingClientRect();
      return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element)?.closest?.("[data-ss-panel]")) return;
      const s = hit(e.clientX, e.clientY);
      if (s) { e.preventDefault(); open(s); return; }
      const label = (e.target as Element)?.closest?.("label");
      const forSel = label?.htmlFor ? document.getElementById(label.htmlFor) : label?.querySelector("select");
      if (forSel instanceof HTMLSelectElement && forSel.dataset.searchable === "1" && !(e.target as Element).closest("input, textarea, button, a")) { e.preventDefault(); open(forSel); }
    };
    const onKey = (e: KeyboardEvent) => {
      const s = e.target;
      if (!(s instanceof HTMLSelectElement) || s.dataset.searchable !== "1" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (["Enter", " ", "ArrowDown", "ArrowUp", "F4"].includes(e.key)) { e.preventDefault(); open(s); }
      else if (e.key.length === 1) { e.preventDefault(); open(s, e.key); }
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("keydown", onKey, true); };
  }, [open]);

  // painel aberto: acompanha rolagem, fecha ao clicar fora ou se a lista sumir
  useEffect(() => {
    if (!sel) return;
    inputRef.current?.focus({ preventScroll: true });
    const t = setTimeout(() => { if (document.activeElement !== inputRef.current) inputRef.current?.focus({ preventScroll: true }); }, 30);
    const reposition = () => { if (!sel.isConnected) close(false); else setRect(sel.getBoundingClientRect()); };
    const outside = (e: MouseEvent) => { const el = e.target as Element; if (!el.closest("[data-ss-panel]") && el !== sel) close(false); };
    window.addEventListener("scroll", reposition, true); window.addEventListener("resize", reposition);
    document.addEventListener("mousedown", outside);
    if (window.innerWidth < 768) document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", reposition, true); window.removeEventListener("resize", reposition);
      document.removeEventListener("mousedown", outside); document.body.style.overflow = "";
    };
  }, [sel, close]);
  useEffect(() => { close(false); }, [path, close]);

  const options = useMemo(() => (sel ? readOptions(sel) : []), [sel]);
  const filtered = useMemo(() => {
    // cada palavra digitada precisa aparecer (singular ou plural: "lateral" acha "laterais")
    const words = norm(q).split(/\s+/).filter(Boolean).map((w) => termForms(w));
    return options.filter((o) => { const t = norm(`${o.label} ${o.group ?? ""}`); return !words.length || words.every((forms) => forms.some((f) => t.includes(f))); });
  }, [options, q]);
  const pickable = filtered.filter((o) => !o.disabled);

  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-ss-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!sel || !rect) return null;
  const current = sel.value;
  const pick = (o: Opt) => { if (o.disabled) return; choose(sel, o.value); close(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, pickable.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (pickable[active]) pick(pickable[active]); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close();
  };

  // posição: no computador, logo abaixo (ou acima) da lista; no celular, painel de baixo para cima
  const vh = window.innerHeight;
  const below = vh - rect.bottom; const up = below < 280 && rect.top > below;
  const style: React.CSSProperties = mobile ? {} : {
    position: "fixed", left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 300) - 8)), width: Math.max(rect.width, 300),
    ...(up ? { bottom: vh - rect.top + 4, maxHeight: Math.min(380, rect.top - 12) } : { top: rect.bottom + 4, maxHeight: Math.min(380, below - 12) }),
  };
  let idx = -1; let lastGroup: string | null = null;
  const title = (sel.labels?.[0]?.textContent ?? sel.getAttribute("aria-label") ?? "").replace("*", "").trim();

  return createPortal(
    <div data-ss-panel className={mobile ? "fixed inset-0 z-[80] flex flex-col justify-end bg-black/40" : ""} onMouseDown={(e) => { if (mobile && e.target === e.currentTarget) close(false); }}>
      <div role="dialog" aria-label={title || "Selecionar"} style={style}
        className={`z-[80] flex flex-col overflow-hidden border border-line bg-surface text-ink shadow-xl ${mobile ? "max-h-[75dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]" : "rounded-md"}`}>
        {mobile && <div className="flex items-center justify-between px-4 pb-1 pt-3"><p className="text-sm font-medium">{title || "Selecionar"}</p><button type="button" className="h-9 px-2 text-sm text-muted" onClick={() => close()}>Fechar</button></div>}
        <div className="border-b border-line p-2">
          <input ref={inputRef} autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="Digite para buscar…" aria-label="Buscar na lista" autoComplete="off" enterKeyHint="search"
            role="combobox" aria-expanded="true" aria-controls="ss-list" aria-activedescendant={pickable[active] ? `ss-opt-${active}` : undefined}
            className="h-10 w-full rounded border border-line bg-canvas px-3 text-base outline-none focus:border-ink sm:text-sm" data-ss-input />
        </div>
        <ul id="ss-list" ref={listRef} role="listbox" className="min-h-0 flex-1 overflow-y-auto py-1 text-sm">
          {filtered.length === 0 && <li className="px-4 py-6 text-center text-muted">Nada encontrado para “{q}”.</li>}
          {filtered.map((o) => {
            const header = o.group && o.group !== lastGroup ? o.group : null; lastGroup = o.group;
            const i = o.disabled ? -1 : ++idx;
            const isActive = i === active; const isCurrent = o.value === current;
            return (
              <li key={`${o.group}|${o.value}|${o.label}`} role="presentation">
                {header && <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted">{header}</p>}
                <button type="button" role="option" id={i >= 0 ? `ss-opt-${i}` : undefined} aria-selected={isCurrent} disabled={o.disabled}
                  data-ss-index={i} data-ss-option={o.value}
                  onMouseEnter={() => i >= 0 && setActive(i)} onClick={() => pick(o)}
                  className={`flex w-full items-center gap-2 px-3 text-left ${mobile ? "py-3" : "py-2"} ${o.group ? "pl-5" : ""} ${isActive ? "bg-ink/[0.07]" : ""} ${o.placeholder ? "text-muted" : ""} disabled:opacity-40`}>
                  <span className="min-w-0 flex-1"><Highlight text={o.label} q={q} /></span>
                  {isCurrent && <span aria-hidden="true" className="text-xs">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {q && <p className="border-t border-line px-3 py-1.5 text-[11px] text-muted">{pickable.length} de {options.filter((o) => !o.disabled).length} opções</p>}
      </div>
    </div>,
    document.body,
  );
}

/** Destaca no nome os trechos digitados (sem diferenciar acento). */
function Highlight({ text, q }: { text: string; q: string }) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const n = [...text].map((c) => (norm(c).length === 1 ? norm(c) : c.toLowerCase())).join(""); const marks = new Array(text.length).fill(false);
  for (const w of words.flatMap((x) => termForms(x))) { let i = n.indexOf(w); while (i >= 0) { for (let k = i; k < i + w.length; k++) marks[k] = true; i = n.indexOf(w, i + w.length); } }
  const parts: { t: string; m: boolean }[] = [];
  for (let i = 0; i < text.length; i++) { const last = parts[parts.length - 1]; if (last && last.m === marks[i]) last.t += text[i]; else parts.push({ t: text[i], m: marks[i] }); }
  return <>{parts.map((p, i) => (p.m ? <mark key={i} className="rounded-sm bg-brand-soft px-0 text-ink">{p.t}</mark> : <span key={i}>{p.t}</span>))}</>;
}
