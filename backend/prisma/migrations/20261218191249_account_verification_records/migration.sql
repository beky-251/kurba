-- CreateEnum
CREATE TYPE "AccountVerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "AccountVerificationMethod" AS ENUM ('ADMIN_MANUAL_REVIEW');

-- CreateTable
CREATE TABLE "account_verification_records" (
    "id" UUID NOT NULL,
    "merchant_account_id" UUID NOT NULL,
    "method" "AccountVerificationMethod" NOT NULL,
    "status" "AccountVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_user_id" UUID,
    "reason_code" VARCHAR(100),
    "notes" VARCHAR(1000),
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "account_verification_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_verification_records_merchant_account_id_status_cre_idx" ON "account_verification_records"("merchant_account_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "account_verification_records_reviewed_by_user_id_reviewed_a_idx" ON "account_verification_records"("reviewed_by_user_id", "reviewed_at");

-- AddForeignKey
ALTER TABLE "account_verification_records" ADD CONSTRAINT "account_verification_records_merchant_account_id_fkey" FOREIGN KEY ("merchant_account_id") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_verification_records" ADD CONSTRAINT "account_verification_records_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ensure completed manual reviews always identify their reviewer and timestamp.
ALTER TABLE "account_verification_records"
ADD CONSTRAINT "account_verification_review_state_check"
CHECK (
    (
        "status" = 'PENDING'
        AND "reviewed_by_user_id" IS NULL
        AND "reviewed_at" IS NULL
    )
    OR
    (
        "status" IN ('APPROVED', 'REJECTED', 'UNAVAILABLE')
        AND "reviewed_by_user_id" IS NOT NULL
        AND "reviewed_at" IS NOT NULL
    )
);