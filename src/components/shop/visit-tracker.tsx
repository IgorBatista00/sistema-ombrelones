"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

let first = true;

/** Conta a página vista (aba Marketing). Não usa cookies nem guarda nada no navegador. */
export function VisitTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!path) return;
    const q = new URLSearchParams(window.location.search);
    const body = JSON.stringify({ p: path, r: first ? document.referrer : "", u: first ? q.get("utm_source") : null, e: first ? 1 : 0 });
    first = false;
    try {
      if (!navigator.sendBeacon?.("/api/t", new Blob([body], { type: "application/json" }))) {
        fetch("/api/t", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
      }
    } catch { /* ignora */ }
  }, [path]);
  return null;
}
