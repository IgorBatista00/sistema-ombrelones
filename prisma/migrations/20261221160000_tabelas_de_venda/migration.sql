-- Tabelas de venda por usuário
CREATE TABLE "SalesTable" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SalesTable_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SalesTableItem" (
    "id" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "ipiBps" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "SalesTableItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SalesTableItem_tableId_variantId_key" ON "SalesTableItem"("tableId", "variantId");
CREATE INDEX "SalesTableItem_variantId_idx" ON "SalesTableItem"("variantId");
ALTER TABLE "SalesTableItem" ADD CONSTRAINT "SalesTableItem_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "SalesTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdminUser" ADD COLUMN "salesTableId" TEXT;
