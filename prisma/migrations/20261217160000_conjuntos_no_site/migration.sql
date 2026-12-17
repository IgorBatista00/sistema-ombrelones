-- Conjuntos (kits) à venda no site: itens que compõem cada produto-conjunto
CREATE TABLE "ProductKitItem" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductKitItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProductKitItem_productId_variantId_key" ON "ProductKitItem"("productId", "variantId");
CREATE INDEX "ProductKitItem_variantId_idx" ON "ProductKitItem"("variantId");
ALTER TABLE "ProductKitItem" ADD CONSTRAINT "ProductKitItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductKitItem" ADD CONSTRAINT "ProductKitItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
