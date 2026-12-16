-- Ordem de compra: foto e IPI por item
ALTER TABLE "PurchaseOrderItem" ADD COLUMN "imageUrl" TEXT, ADD COLUMN "ipiPct" DECIMAL(5,2);
