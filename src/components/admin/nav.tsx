"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MenuIcon, MenuItem } from "@/modules/admin/menu";

/** Ícones de traço simples (24×24), desenhados para o painel. */
const PATHS: Record<MenuIcon, string> = {
  sun: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z",
  dashboard: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  bag: "M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 0 1 6 0v2",
  file: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  funnel: "M4 5h16l-6 7v6l-4 2v-8L4 5z",
  users: "M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 3 3 6",
  store: "M4 9l1.5-5h13L20 9M4 9h16v2a3 3 0 0 1-5.3 1.9A3 3 0 0 1 12 14a3 3 0 0 1-2.7-1.1A3 3 0 0 1 4 11V9zM5 13v7h14v-7M10 20v-4h4v4",
  package: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5l8-4.5M12 12v9M8 5.2l8 4.6",
  tag: "M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01",
  percent: "M19 5 5 19M7 9a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4z",
  chart: "M4 20h16M7 16v-5M12 16V7M17 16v-8",
  chat: "M4 19l1.4-4A8 8 0 1 1 9 18.6L4 19zM9 11h.01M12 11h.01M15 11h.01",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9a1.5 1.5 0 1 0 0-.01",
  boxes: "M3 13h8v8H3zM13 13h8v8h-8zM8 3h8v8H8z",
  clipboard: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4",
  factory: "M3 21V11l5 3V11l5 3V8l5 3V4h3v17H3zM7 17h2M12 17h2M17 17h1",
  calculator: "M6 3h12v18H6zM9 7h6v3H9zM9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01M15 17h.01",
  truck: "M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4z",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5z",
  wallet: "M4 7h15a1 1 0 0 1 1 1v11H4zM4 7l12-3v3M16 13h.01",
  bank: "M3 10l9-6 9 6M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18",
  userCog: "M10 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6h2M18 15a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM18 13v2M18 19v2M21 17h-1M16 17h-1",
  gear: "M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1",
};

function Icon({ name }: { name: MenuIcon }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}

type Group = { label: string; items: MenuItem[] };

export function AdminNav({ groups, horizontal, large }: { groups: Group[]; horizontal?: boolean; large?: boolean }) {
  const path = usePathname();
  const active = (h: string) => (h === "/admin" ? path === h : path === h || path.startsWith(`${h}/`));
  const link = (i: MenuItem) => (
    <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined}
      className={`flex items-center gap-2.5 whitespace-nowrap rounded px-3 ${large ? "py-3 text-base" : "py-2 text-sm"} transition-colors ${active(i.href) ? "bg-ink text-canvas" : "text-muted hover:bg-ink/5 hover:text-ink"}`}>
      <Icon name={i.icon} />{i.label}
    </Link>
  );

  if (horizontal) {
    // Celular: uma linha rolável, com o nome do setor entre os itens
    return (
      <nav aria-label="Painel" className="flex items-center gap-1 overflow-x-auto px-3 py-2">
        {groups.map((g, gi) => (
          <div key={g.label} className="flex shrink-0 items-center gap-1">
            {gi > 0 && <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />}
            {g.items.map(link)}
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Painel" className={`flex flex-col gap-5 px-3 pb-6 ${large ? "sm:grid sm:grid-cols-2 sm:gap-x-6" : ""}`}>
      {groups.map((g, gi) => (
        <div key={g.label} role="group" aria-labelledby={`menu-g${gi}`}>
          <p id={`menu-g${gi}`} className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-muted/80">{g.label}</p>
          <div className="flex flex-col gap-0.5">{g.items.map(link)}</div>
        </div>
      ))}
    </nav>
  );
}
