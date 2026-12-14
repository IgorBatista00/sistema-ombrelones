-- Contador próprio de acessos da loja (aba Marketing). Sem cookies e sem IP gravado.
CREATE TABLE "PageView" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "path" TEXT NOT NULL,
  "productId" TEXT,
  "visitor" TEXT NOT NULL,
  "entry" BOOLEAN NOT NULL DEFAULT false,
  "source" TEXT NOT NULL,
  "refHost" TEXT,
  "device" TEXT NOT NULL,
  CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PageView_createdAt_idx" ON "PageView"("createdAt");
CREATE INDEX "PageView_productId_createdAt_idx" ON "PageView"("productId", "createdAt");
