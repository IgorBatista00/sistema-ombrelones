import { notFound } from "next/navigation";
import { requireAdminPage } from "@/modules/auth/session";
import { clientOptions, quoteProductOptions } from "@/modules/quotes/service";
import { companyHeader, loadSheet } from "@/modules/quotes/sheet-data";
import { QuoteEditor } from "@/components/admin/quote-editor";
import { profilesFor } from "@/modules/pricing/profiles";
import { assertQuote, scopeOf } from "@/modules/admin-users/scope";
import { tablePricesFor } from "@/modules/pricing/sales-tables";
import { getOrderCategories } from "@/modules/quotes/categories";

export default async function EditQuote({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdminPage("ORDERS");
  const scope = scopeOf(v);
  const { id } = await params;
  try { await assertQuote(scope, id); } catch { notFound(); }
  const [products, clients, company, categories] = await Promise.all([tablePricesFor(v.admin.salesTableId).then(quoteProductOptions), clientOptions(scope), companyHeader(), getOrderCategories()]);
  const sheet = await loadSheet(id, products);
  if (!sheet) notFound();
  const com = v.admin.level === "COMERCIAL"; // sem custo no navegador do Comercial
  return <QuoteEditor internal={!com} profiles={await profilesFor(v.admin, sheet.markupProfileId)} key={sheet.id} products={com ? products.map((p) => ({ ...p, unitCostCents: null })) : products} clients={clients} company={company} initial={com ? { ...sheet, items: sheet.items.map((i) => ({ ...i, unitCostCents: null })) } : sheet} categories={categories} />;
}
