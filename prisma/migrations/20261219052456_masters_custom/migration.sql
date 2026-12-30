-- CreateEnum
CREATE TYPE "SizeUnit" AS ENUM ('IN', 'CM');

-- AlterTable
ALTER TABLE "LabelSpec" ADD COLUMN     "unit" "SizeUnit" NOT NULL DEFAULT 'IN';

-- AlterTable
ALTER TABLE "Pouch" ADD COLUMN     "type" TEXT,
ADD COLUMN     "unit" "SizeUnit" NOT NULL DEFAULT 'IN';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "ProductPouchFill" ADD COLUMN     "fillMode" "FillMode",
ADD COLUMN     "fillStepGrams" INTEGER,
ADD COLUMN     "maxFillGrams" INTEGER,
ADD COLUMN     "minFillGrams" INTEGER;

-- CreateTable
CREATE TABLE "ShippingZone" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "states" TEXT[],

    CONSTRAINT "ShippingZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingRule" (
    "id" TEXT NOT NULL,
    "pouchId" TEXT,
    "zoneId" TEXT,
    "minQty" INTEGER NOT NULL DEFAULT 1,
    "ratePaise" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShippingRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShippingZone_name_key" ON "ShippingZone"("name");

-- CreateIndex
CREATE INDEX "ShippingRule_sortOrder_idx" ON "ShippingRule"("sortOrder");

-- AddForeignKey
ALTER TABLE "ShippingRule" ADD CONSTRAINT "ShippingRule_pouchId_fkey" FOREIGN KEY ("pouchId") REFERENCES "Pouch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShippingRule" ADD CONSTRAINT "ShippingRule_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "ShippingZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep the new tables out of Supabase's public Data API (see 20261218060000).
ALTER TABLE "ShippingZone" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShippingRule" ENABLE ROW LEVEL SECURITY;
