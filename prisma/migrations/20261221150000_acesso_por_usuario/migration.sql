-- Acesso por usuário (áreas, abas e markups) e vendedor responsável pelo cliente
ALTER TABLE "AdminUser" ADD COLUMN "customAccess" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AdminUser" ADD COLUMN "hiddenTabs" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "AdminUser" ADD COLUMN "markupIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Client" ADD COLUMN "ownerId" TEXT;
CREATE INDEX "Client_ownerId_idx" ON "Client"("ownerId");
-- quem cadastrou passa a ser o vendedor responsável (só quando é um usuário do painel)
UPDATE "Client" c SET "ownerId" = c."createdById" WHERE EXISTS (SELECT 1 FROM "AdminUser" a WHERE a."userId" = c."createdById");
