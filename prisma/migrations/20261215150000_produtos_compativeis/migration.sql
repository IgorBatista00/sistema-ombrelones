-- Itens compatíveis (base, capa…) escolhidos no painel
CREATE TABLE "ProductCompatible" (
    "productId" TEXT NOT NULL,
    "compatibleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductCompatible_pkey" PRIMARY KEY ("productId","compatibleId")
);
CREATE INDEX "ProductCompatible_compatibleId_idx" ON "ProductCompatible"("compatibleId");
ALTER TABLE "ProductCompatible" ADD CONSTRAINT "ProductCompatible_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductCompatible" ADD CONSTRAINT "ProductCompatible_compatibleId_fkey" FOREIGN KEY ("compatibleId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
