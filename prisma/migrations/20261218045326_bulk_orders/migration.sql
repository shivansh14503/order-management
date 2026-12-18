-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('WHITE_LABEL', 'BULK');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "type" "OrderType" NOT NULL DEFAULT 'WHITE_LABEL';

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'pcs',
ALTER COLUMN "pouchId" DROP NOT NULL,
ALTER COLUMN "labelCode" DROP NOT NULL;

-- CreateTable
CREATE TABLE "ProductBulkRate" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "ratePerKgPaise" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductBulkRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductBulkRate_productId_effectiveFrom_idx" ON "ProductBulkRate"("productId", "effectiveFrom");

-- AddForeignKey
ALTER TABLE "ProductBulkRate" ADD CONSTRAINT "ProductBulkRate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
