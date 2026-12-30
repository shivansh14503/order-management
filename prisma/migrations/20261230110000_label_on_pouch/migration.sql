-- A label belongs to its pouch now: its name, size and rates move from LabelSpec onto the pouch.
-- A label size that was shared is copied to every pouch that used it, with its full rate history,
-- so no price changes. Label sizes that no pouch used are dropped. Orders keep their own copies.

-- Pouch: the label's name and size
ALTER TABLE "Pouch" ADD COLUMN "labelCode" TEXT,
ADD COLUMN "labelWidthIn" DOUBLE PRECISION,
ADD COLUMN "labelHeightIn" DOUBLE PRECISION,
ADD COLUMN "labelUnit" "SizeUnit" NOT NULL DEFAULT 'IN';

UPDATE "Pouch" p
SET "labelCode" = l."code", "labelWidthIn" = l."widthIn", "labelHeightIn" = l."heightIn", "labelUnit" = l."unit"
FROM "LabelSpec" l
WHERE l."id" = p."labelSpecId";

ALTER TABLE "Pouch" ALTER COLUMN "labelCode" SET NOT NULL,
ALTER COLUMN "labelWidthIn" SET NOT NULL,
ALTER COLUMN "labelHeightIn" SET NOT NULL;

-- LabelRate: one set of rows per pouch
ALTER TABLE "LabelRate" DROP CONSTRAINT "LabelRate_labelSpecId_fkey";
DROP INDEX "LabelRate_labelSpecId_effectiveFrom_idx";
ALTER TABLE "LabelRate" ADD COLUMN "pouchId" TEXT, ALTER COLUMN "labelSpecId" DROP NOT NULL;

INSERT INTO "LabelRate" ("id", "pouchId", "ratePaise", "effectiveFrom", "createdById", "createdAt")
SELECT gen_random_uuid()::text, p."id", r."ratePaise", r."effectiveFrom", r."createdById", r."createdAt"
FROM "LabelRate" r
JOIN "Pouch" p ON p."labelSpecId" = r."labelSpecId";

DELETE FROM "LabelRate" WHERE "pouchId" IS NULL;

ALTER TABLE "LabelRate" DROP COLUMN "labelSpecId", ALTER COLUMN "pouchId" SET NOT NULL;
CREATE INDEX "LabelRate_pouchId_effectiveFrom_idx" ON "LabelRate"("pouchId", "effectiveFrom");
ALTER TABLE "LabelRate" ADD CONSTRAINT "LabelRate_pouchId_fkey" FOREIGN KEY ("pouchId") REFERENCES "Pouch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- LabelSpec is no longer used
ALTER TABLE "Pouch" DROP CONSTRAINT "Pouch_labelSpecId_fkey", DROP COLUMN "labelSpecId";
DROP TABLE "LabelSpec";
