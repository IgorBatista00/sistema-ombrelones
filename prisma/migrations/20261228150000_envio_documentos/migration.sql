-- Envio da NF e boletos ao cliente (link público por token)
CREATE TABLE "SaleDispatch" (
  "id" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentById" TEXT NOT NULL,
  "sentBy" TEXT NOT NULL,
  "email" TEXT,
  "emailStatus" TEXT NOT NULL,
  "whatsapp" TEXT,
  "docIds" TEXT[],
  CONSTRAINT "SaleDispatch_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SaleDispatch_tokenHash_key" ON "SaleDispatch"("tokenHash");
CREATE INDEX "SaleDispatch_saleId_sentAt_idx" ON "SaleDispatch"("saleId", "sentAt");
ALTER TABLE "SaleDispatch" ADD CONSTRAINT "SaleDispatch_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
