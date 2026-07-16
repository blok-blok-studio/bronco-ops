-- DropForeignKey
ALTER TABLE "Job" DROP CONSTRAINT "Job_customerId_fkey";

-- AlterTable
ALTER TABLE "Job" DROP COLUMN "description",
ADD COLUMN     "aiAnswered" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "completion" JSONB,
ADD COLUMN     "confirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "contract" JSONB,
ADD COLUMN     "coords" JSONB,
ADD COLUMN     "depositInvoice" JSONB,
ADD COLUMN     "desc" TEXT,
ADD COLUMN     "enroute" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fresh" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "invoice" JSONB,
ADD COLUMN     "liveLocation" JSONB,
ADD COLUMN     "materialsCost" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "messages" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "quote" JSONB,
ADD COLUMN     "requestedWindow" TEXT,
ADD COLUMN     "sortOrder" INTEGER,
ADD COLUMN     "tracking" JSONB;

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "ts" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterEntry" (
    "email" TEXT NOT NULL,
    "ts" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterEntry_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

