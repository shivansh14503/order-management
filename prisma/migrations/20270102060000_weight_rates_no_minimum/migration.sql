-- Cheaper rates start from a weight of the fruit on the order, not from a number of pouches,
-- and pouches have no minimum quantity any more. Orders already placed are not touched.

-- ProductVolumeRate: pouches become grams, at the weight that goes in the pouch (the starting weight
-- where the partner chooses). A rate for any pouch uses the product's lightest pouch, so that it
-- keeps starting early enough for every pouch size.
ALTER TABLE "ProductVolumeRate" ADD COLUMN "minGrams" INTEGER;

UPDATE "ProductVolumeRate" v
SET "minGrams" = LEAST(v."minQty"::bigint * lightest.grams, 2147483647)::integer
FROM (
  SELECT r."id", MIN(f."fillGrams") AS grams
  FROM "ProductVolumeRate" r
  JOIN "ProductPouchFill" f ON f."productId" = r."productId" AND (r."pouchId" IS NULL OR f."pouchId" = r."pouchId")
  GROUP BY r."id"
) lightest
WHERE lightest."id" = v."id";

-- What is left was for a pouch the product isn't sold in, so it never applied to any order.
DELETE FROM "ProductVolumeRate" WHERE "minGrams" IS NULL;

DROP INDEX "ProductVolumeRate_productId_minQty_idx";
ALTER TABLE "ProductVolumeRate" DROP CONSTRAINT "ProductVolumeRate_pouchId_fkey",
DROP COLUMN "pouchId",
DROP COLUMN "minQty",
ALTER COLUMN "minGrams" SET NOT NULL;
CREATE INDEX "ProductVolumeRate_productId_minGrams_idx" ON "ProductVolumeRate"("productId", "minGrams");

-- Pouch: no minimum, and any number of pouches. Steps of 100 would still have meant at least 100.
ALTER TABLE "Pouch" DROP COLUMN "minQty",
ALTER COLUMN "qtyStep" SET DEFAULT 1;
UPDATE "Pouch" SET "qtyStep" = 1;
