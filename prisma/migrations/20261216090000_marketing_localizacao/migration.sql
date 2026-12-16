-- Localização aproximada das visitas (sem IP)
ALTER TABLE "PageView" ADD COLUMN "country" TEXT, ADD COLUMN "region" TEXT, ADD COLUMN "city" TEXT;
