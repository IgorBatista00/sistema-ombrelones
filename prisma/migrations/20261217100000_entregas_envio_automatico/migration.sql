-- Entregas: envio automático no dia seguinte ao fechamento, horário do envio e reprogramação
ALTER TABLE "Delivery" ADD COLUMN "scheduleMode" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Delivery" ADD COLUMN "windowFrom" TEXT;
ALTER TABLE "Delivery" ADD COLUMN "windowTo" TEXT;
ALTER TABLE "Delivery" ADD COLUMN "rescheduleCount" INTEGER NOT NULL DEFAULT 0;
-- pedidos ainda sem data entram na regra automática (a regra pode ser desligada em Entregas)
UPDATE "Delivery" SET "scheduleMode" = 'AUTO' WHERE "status" = 'A_AGENDAR' AND "scheduledAt" IS NULL;
-- já agendados mantêm a data combinada
UPDATE "Delivery" SET "scheduleMode" = 'CLIENTE' WHERE "status" IN ('AGENDADA', 'EM_ROTA') AND "scheduledAt" IS NOT NULL;
