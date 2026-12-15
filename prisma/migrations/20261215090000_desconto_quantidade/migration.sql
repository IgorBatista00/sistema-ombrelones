-- Desconto por quantidade: lista de preço "VOLUME" (preço da margem mínima, vale a partir de 3 unidades do mesmo item).
INSERT INTO "PriceList" ("id", "code", "name", "isDefault")
VALUES ('pl_volume_qtd', 'VOLUME', 'Desconto por quantidade (margem mínima)', false)
ON CONFLICT ("code") DO NOTHING;
