-- CreateEnum
CREATE TYPE "FillMode" AS ENUM ('FIXED', 'ADJUSTABLE');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "billTo" JSONB;

-- AlterTable
ALTER TABLE "Pouch" ADD COLUMN     "fillMode" "FillMode" NOT NULL DEFAULT 'FIXED',
ADD COLUMN     "fillStepGrams" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "maxFillGrams" INTEGER,
ADD COLUMN     "minFillGrams" INTEGER;
