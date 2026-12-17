-- CreateEnum
CREATE TYPE "ScheduleMode" AS ENUM ('READY_BY', 'PICKUP_AT');

-- CreateEnum
CREATE TYPE "ScheduleNegotiationStatus" AS ENUM ('NONE', 'CONFIRMED', 'ALTERNATIVE_PROPOSED', 'CUSTOMER_ACCEPTED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH_AT_SHOP', 'UPI_DEMO');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PAY_AT_SHOP', 'DEMO_PENDING', 'DEMO_PAID', 'DEMO_FAILED', 'VOIDED');

-- CreateEnum
CREATE TYPE "OrderItemKind" AS ENUM ('CATALOG', 'CUSTOM_TEXT');

-- CreateEnum
CREATE TYPE "OrderItemApprovalStatus" AS ENUM ('CONFIRMED', 'PENDING_MERCHANT', 'AVAILABLE_QUOTED', 'UNAVAILABLE', 'CUSTOMER_REMOVED');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "confirmedTime" TIMESTAMP(3),
ADD COLUMN     "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH_AT_SHOP',
ADD COLUMN     "paymentReference" TEXT,
ADD COLUMN     "paymentSimulatedNotice" TEXT,
ADD COLUMN     "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PAY_AT_SHOP',
ADD COLUMN     "proposedTime" TIMESTAMP(3),
ADD COLUMN     "proposedWindowLabel" TEXT,
ADD COLUMN     "requestedTime" TIMESTAMP(3),
ADD COLUMN     "requiresCustomerConfirmation" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "scheduleMode" "ScheduleMode" NOT NULL DEFAULT 'READY_BY',
ADD COLUMN     "scheduleProposalReason" TEXT,
ADD COLUMN     "scheduleStatus" "ScheduleNegotiationStatus" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "approvalStatus" "OrderItemApprovalStatus" NOT NULL DEFAULT 'CONFIRMED',
ADD COLUMN     "customText" TEXT,
ADD COLUMN     "itemKind" "OrderItemKind" NOT NULL DEFAULT 'CATALOG',
ADD COLUMN     "merchantNote" TEXT,
ADD COLUMN     "requestedQuantityText" TEXT,
ALTER COLUMN "productId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "OtpVerification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "fullName" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "orderId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "actorRole" "UserRole",
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OtpVerification_identifier_createdAt_idx" ON "OtpVerification"("identifier", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_targetType_targetId_createdAt_idx" ON "ActivityLog"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "SupportTicket_userId_createdAt_idx" ON "SupportTicket"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_paymentMethod_paymentStatus_idx" ON "Order"("paymentMethod", "paymentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
