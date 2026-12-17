-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "rejectionReason" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "addressLine" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "pincode" TEXT,
ADD COLUMN     "profileNote" TEXT,
ADD COLUMN     "state" TEXT;
