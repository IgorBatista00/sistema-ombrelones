import type { AdminPermission } from "@prisma/client";

/** Setores do menu, na ordem em que aparecem. */
export const MENU_GROUPS = ["Visão geral", "Vendas", "Produtos e preços", "Marketing", "Compras e estoque", "Logística", "Gestão"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

export type MenuIcon =
  | "sun" | "dashboard" | "bag" | "file" | "funnel" | "users" | "store" | "package" | "tag" | "percent"
  | "chart" | "chat" | "image" | "boxes" | "clipboard" | "factory" | "calculator" | "truck" | "pin" | "wallet" | "bank" | "userCog" | "gear";

/** Itens do menu do painel: setor, ícone e a(s) permissão(ões) que liberam cada um. */
export const MENU: { href: string; label: string; group: MenuGroup; icon: MenuIcon; perm: AdminPermission | AdminPermission[]; levels?: string[] }[] = [
  { href: "/admin/meu-dia", label: "Meu dia", group: "Visão geral", icon: "sun", perm: ["DASHBOARD", "ORDERS", "LOGISTICS", "FINANCE", "STOCK"] },
  { href: "/admin", label: "Dashboard", group: "Visão geral", icon: "dashboard", perm: "DASHBOARD" },
  { href: "/admin/painel-teste", label: "Painel (teste)", group: "Visão geral", icon: "chart", perm: "DASHBOARD" }, // TESTE: para remover, apague esta linha e a pasta src/app/admin/painel-teste

  { href: "/admin/pedidos", label: "Pedidos", group: "Vendas", icon: "bag", perm: "ORDERS" },
  { href: "/admin/orcamentos", label: "Orçamentos", group: "Vendas", icon: "file", perm: "ORDERS" },
  { href: "/admin/funil", label: "Funil de orçamentos", group: "Vendas", icon: "funnel", perm: "ORDERS" },
  { href: "/admin/clientes", label: "Clientes", group: "Vendas", icon: "users", perm: "CUSTOMERS" },
  { href: "/admin/minhas-vendas", label: "Minhas vendas", group: "Vendas", icon: "chart", perm: "ORDERS", levels: ["COMERCIAL"] },
  { href: "/admin/mercadolivre", label: "Mercado Livre", group: "Vendas", icon: "store", perm: ["ORDERS", "FINANCE", "LOGISTICS"] },

  { href: "/admin/produtos", label: "Produtos", group: "Produtos e preços", icon: "package", perm: "PRODUCTS" },
  { href: "/admin/tabela", label: "Tabela de preços", group: "Produtos e preços", icon: "tag", perm: "PRODUCTS" },
  { href: "/admin/lojista-tabela", label: "Lojista Tabela", group: "Produtos e preços", icon: "calculator", perm: "PRODUCTS" },
  { href: "/admin/markup", label: "Markup", group: "Produtos e preços", icon: "percent", perm: "PRODUCTS" },

  { href: "/admin/marketing", label: "Marketing", group: "Marketing", icon: "chart", perm: "DASHBOARD" },
  { href: "/admin/banners", label: "Banners da loja", group: "Marketing", icon: "image", perm: "PRODUCTS" },
  { href: "/admin/catalogo", label: "Catálogo em PDF", group: "Marketing", icon: "file", perm: "ORDERS" },
  { href: "/admin/whatsapp", label: "Catálogo WhatsApp", group: "Marketing", icon: "chat", perm: "PRODUCTS" },

  { href: "/admin/estoque", label: "Estoque", group: "Compras e estoque", icon: "boxes", perm: "STOCK" },
  { href: "/admin/ordens-compra", label: "Ordens de compra", group: "Compras e estoque", icon: "clipboard", perm: "STOCK" },
  { href: "/admin/fornecedores", label: "Fornecedores", group: "Compras e estoque", icon: "factory", perm: "PRODUCTS" },
  { href: "/admin/tabela-custos", label: "Tabela de custos", group: "Compras e estoque", icon: "calculator", perm: "PRODUCTS" },

  { href: "/admin/logistica", label: "Logística", group: "Logística", icon: "truck", perm: "LOGISTICS" },
  { href: "/admin/entregas", label: "Entregas", group: "Logística", icon: "pin", perm: "LOGISTICS" },

  { href: "/admin/financeiro", label: "Financeiro", group: "Gestão", icon: "wallet", perm: "FINANCE" },
  { href: "/admin/caixa", label: "Caixa", group: "Gestão", icon: "bank", perm: "FINANCE" },
  { href: "/admin/usuarios", label: "Usuários", group: "Gestão", icon: "userCog", perm: "ADMIN_USERS" },
  { href: "/admin/configuracoes", label: "Configurações", group: "Gestão", icon: "gear", perm: "SETTINGS" },
];

export type MenuItem = { href: string; label: string; group: MenuGroup; icon: MenuIcon };

const can = (perms: readonly string[]) => (m: (typeof MENU)[number]) => (Array.isArray(m.perm) ? m.perm : [m.perm]).some((p) => perms.includes(p));

/** Itens liberados, na ordem do menu (setor por setor). */
export const allowedMenu = (perms: readonly string[], hidden: readonly string[] = [], level: string | null = null): MenuItem[] =>
  MENU.filter(can(perms)).filter((m) => !hidden.includes(m.href) && (!m.levels || (level != null && m.levels.includes(level)))).map(({ href, label, group, icon }) => ({ href, label, group, icon }));

/** Itens liberados agrupados por setor; setores sem nenhum item liberado não aparecem. */
export const allowedMenuGroups = (perms: readonly string[], hidden: readonly string[] = [], level: string | null = null) => {
  const items = allowedMenu(perms, hidden, level);
  return MENU_GROUPS.map((g) => ({ label: g, items: items.filter((i) => i.group === g) })).filter((g) => g.items.length > 0);
};

/** Primeira página que a pessoa pode abrir (destino depois do login). */
export const homeFor = (perms: readonly string[], hidden: readonly string[] = [], level: string | null = null) => allowedMenu(perms, hidden, level)[0]?.href ?? "/admin/sem-acesso";

/** A aba (página) está escondida para a pessoa? "/admin" (Dashboard) só bate exato; as demais valem para as subpáginas. */
export const isHiddenPath = (path: string, hidden: readonly string[]) =>
  hidden.some((h) => (h === "/admin" ? path === "/admin" : path === h || path.startsWith(h + "/")));
