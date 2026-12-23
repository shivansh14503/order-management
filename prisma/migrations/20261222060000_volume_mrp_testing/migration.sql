-- Quantity rates per product, MRP per order line with a change log, the back of the pouch,
-- bill-to addresses and team test orders. Only adds; nothing existing is changed.

-- CreateEnum
CREATE TYPE "VolumeRateKind" AS ENUM ('RATE', 'AMOUNT_OFF', 'PERCENT_OFF');

-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "isBilling" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "name" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "isTest" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "baseRatePerKgPaise" INTEGER,
ADD COLUMN     "mrpPaise" INTEGER;

-- AlterTable
ALTER TABLE "Pouch" ADD COLUMN     "backImageUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "backZoneH" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
ADD COLUMN     "backZoneW" DOUBLE PRECISION NOT NULL DEFAULT 0.76,
ADD COLUMN     "backZoneX" DOUBLE PRECISION NOT NULL DEFAULT 0.12,
ADD COLUMN     "backZoneY" DOUBLE PRECISION NOT NULL DEFAULT 0.24;

-- CreateTable
CREATE TABLE "ProductVolumeRate" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "pouchId" TEXT,
    "minQty" INTEGER NOT NULL,
    "kind" "VolumeRateKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductVolumeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PouchBackImage" (
    "pouchId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PouchBackImage_pkey" PRIMARY KEY ("pouchId")
);

-- CreateTable
CREATE TABLE "MrpChange" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "pouchId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "pouchCode" TEXT NOT NULL,
    "fillGrams" INTEGER NOT NULL,
    "oldPaise" INTEGER,
    "newPaise" INTEGER NOT NULL,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "byUserId" TEXT,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MrpChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductVolumeRate_productId_minQty_idx" ON "ProductVolumeRate"("productId", "minQty");

-- CreateIndex
CREATE INDEX "MrpChange_customerId_productId_pouchId_fillGrams_createdAt_idx" ON "MrpChange"("customerId", "productId", "pouchId", "fillGrams", "createdAt");

-- CreateIndex
CREATE INDEX "MrpChange_createdAt_idx" ON "MrpChange"("createdAt");

-- AddForeignKey
ALTER TABLE "ProductVolumeRate" ADD CONSTRAINT "ProductVolumeRate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVolumeRate" ADD CONSTRAINT "ProductVolumeRate_pouchId_fkey" FOREIGN KEY ("pouchId") REFERENCES "Pouch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PouchBackImage" ADD CONSTRAINT "PouchBackImage_pouchId_fkey" FOREIGN KEY ("pouchId") REFERENCES "Pouch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MrpChange" ADD CONSTRAINT "MrpChange_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MrpChange" ADD CONSTRAINT "MrpChange_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- New tables stay closed to Supabase's public API, like every other table.
ALTER TABLE "ProductVolumeRate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PouchBackImage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MrpChange" ENABLE ROW LEVEL SECURITY;
