-- CreateEnum
CREATE TYPE "ProductModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "ShopStatus" ADD VALUE 'REJECTED';

-- DropIndex
DROP INDEX "User_role_idx";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "moderationStatus" "ProductModerationStatus" NOT NULL DEFAULT 'APPROVED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "Product_moderationStatus_isAvailable_idx" ON "Product"("moderationStatus", "isAvailable");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");
