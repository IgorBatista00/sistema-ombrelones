-- Desfazer movimentação de estoque pelo histórico
ALTER TABLE "StockMovement" ADD COLUMN "reversedAt" TIMESTAMP(3);
ALTER TABLE "StockMovement" ADD COLUMN "reversedById" TEXT;
ALTER TABLE "StockMovement" ADD COLUMN "reversalOfId" TEXT;
