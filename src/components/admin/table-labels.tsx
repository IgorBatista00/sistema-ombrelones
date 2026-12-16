"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * No celular, as tabelas do painel viram cartões (CSS em globals.css).
 * Este componente copia o título de cada coluna para as células (data-label), que o CSS mostra ao lado do valor.
 * Tabelas com data-keep-table (documentos e planilhas de edição) ficam como estão.
 */
export function TableLabels() {
  const path = usePathname();
  useEffect(() => {
    const root = document.querySelector(".admin-main");
    if (!root) return;
    const run = () => {
      root.querySelectorAll<HTMLTableElement>("table:not([data-keep-table])").forEach((t) => {
        // junta os pedaços do título com espaço ("Adm" + "1 usuário" → "Adm · 1 usuário")
        const heads = [...t.querySelectorAll("thead tr:last-child th")].map((th) =>
          [...th.childNodes].map((n) => (n.textContent ?? "").trim()).filter(Boolean).join(" · "));
        if (!heads.length) return;
        t.querySelectorAll<HTMLTableRowElement>("tbody tr, tfoot tr").forEach((tr) => {
          // linhas de total (Subtotal, Frete, Total…) viram uma linha simples "nome … valor"
          const first = (tr.children[0]?.textContent ?? "").trim().toLowerCase();
          const summary = tr.closest("tfoot") != null || tr.hasAttribute("data-summary") || /^(subtotal|frete|total|totais|soma)\b/.test(first);
          if (summary !== (tr.dataset.row === "summary")) tr.dataset.row = summary ? "summary" : "";
          let i = 0;
          for (const cell of [...tr.children] as HTMLTableCellElement[]) {
            const label = summary || cell.colSpan > 1 ? "" : heads[i] ?? "";
            if (cell.dataset.label !== label) cell.dataset.label = label;
            // conteúdo composto (foto + textos, campos agrupados): rótulo em cima, conteúdo embaixo
            const kids = [...cell.children];
            const stack = !summary && (kids.filter((c) => (c.textContent ?? "").trim() || c.querySelector("img, input, select")).length >= 2 || kids.some((c) => /^(DIV|P|UL|OL|IMG|FIGURE|TABLE|LABEL)$/.test(c.tagName) && (c.tagName !== "DIV" || (c.textContent ?? "").trim().length > 24 || c.querySelector("img, input, select, textarea, ul") != null)));
            if ((cell.dataset.stack === "1") !== stack) cell.dataset.stack = stack ? "1" : "";
            i += cell.colSpan || 1;
          }
        });
      });
    };
    run();
    const mo = new MutationObserver(run);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [path]);
  return null;
}
