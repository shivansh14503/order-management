-- 1. Product photos are uploaded and stored in ProductImage; tile colours and
--    photo links go away.
CREATE TABLE "ProductImage" (
    "productId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("productId")
);
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductImage" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "Product" ADD COLUMN "imageUpdatedAt" TIMESTAMP(3);
ALTER TABLE "Product" DROP COLUMN "imageUrl";
ALTER TABLE "Product" DROP COLUMN "pastel";

-- 2. Weight rules live only on each fruit x pouch: Fixed or Partner chooses.
--    Fills that followed their pouch's rule take that rule over first.
UPDATE "ProductPouchFill" f
SET "fillMode" = p."fillMode",
    "minFillGrams" = CASE WHEN p."fillMode" = 'ADJUSTABLE' THEN p."minFillGrams" ELSE NULL END,
    "maxFillGrams" = CASE WHEN p."fillMode" = 'ADJUSTABLE' THEN p."maxFillGrams" ELSE NULL END,
    "fillStepGrams" = CASE WHEN p."fillMode" = 'ADJUSTABLE' THEN p."fillStepGrams" ELSE NULL END
FROM "Pouch" p
WHERE f."pouchId" = p."id" AND f."fillMode" IS NULL;

-- A "partner chooses" rule with no range can't work; treat it as fixed.
UPDATE "ProductPouchFill" SET "fillMode" = 'FIXED', "minFillGrams" = NULL, "maxFillGrams" = NULL, "fillStepGrams" = NULL
WHERE "fillMode" = 'ADJUSTABLE' AND ("minFillGrams" IS NULL OR "maxFillGrams" IS NULL);

ALTER TABLE "ProductPouchFill" ALTER COLUMN "fillMode" SET DEFAULT 'FIXED';
ALTER TABLE "ProductPouchFill" ALTER COLUMN "fillMode" SET NOT NULL;

ALTER TABLE "Pouch" DROP COLUMN "fillMode";
ALTER TABLE "Pouch" DROP COLUMN "minFillGrams";
ALTER TABLE "Pouch" DROP COLUMN "maxFillGrams";
ALTER TABLE "Pouch" DROP COLUMN "fillStepGrams";

-- 3. Pouch photos: partners see their label on the real pouch.
CREATE TABLE "PouchImage" (
    "pouchId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PouchImage_pkey" PRIMARY KEY ("pouchId")
);
ALTER TABLE "PouchImage" ADD CONSTRAINT "PouchImage_pouchId_fkey" FOREIGN KEY ("pouchId") REFERENCES "Pouch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PouchImage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Pouch" ADD COLUMN "imageUpdatedAt" TIMESTAMP(3);
