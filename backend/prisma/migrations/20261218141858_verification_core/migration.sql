-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('SUCCESS', 'PENDING', 'FAILED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('SUCCESS', 'PENDING', 'MISMATCH', 'DUPLICATE', 'NOT_FOUND', 'UNAVAILABLE', 'FAILED');

-- CreateEnum
CREATE TYPE "VerificationMethod" AS ENUM ('QR_SCAN', 'RECEIPT_SCAN', 'MANUAL_REFERENCE');

-- CreateEnum
CREATE TYPE "VerificationSource" AS ENUM ('PROVIDER_API', 'SIGNED_WEBHOOK', 'PROVIDER_RECONCILIATION');

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID,
    "merchant_account_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "provider_transaction_id" VARCHAR(255) NOT NULL,
    "provider_reference" VARCHAR(255),
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "received_at" TIMESTAMPTZ(6),
    "confirmed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_requests" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID,
    "merchant_account_id" UUID NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "submitted_reference" VARCHAR(255) NOT NULL,
    "expected_amount_minor" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "method" "VerificationMethod" NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_results" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "transaction_id" UUID,
    "status" "VerificationStatus" NOT NULL,
    "source" "VerificationSource",
    "provider_status" VARCHAR(100),
    "amount_minor" BIGINT,
    "currency" CHAR(3),
    "reason_code" VARCHAR(100),
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_duplicates" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "existing_transaction_id" UUID NOT NULL,
    "detected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_duplicates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transactions_business_id_status_created_at_idx" ON "transactions"("business_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "transactions_merchant_account_id_received_at_idx" ON "transactions"("merchant_account_id", "received_at");

-- CreateIndex
CREATE INDEX "transactions_provider_reference_idx" ON "transactions"("provider_reference");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_provider_id_provider_transaction_id_key" ON "transactions"("provider_id", "provider_transaction_id");

-- CreateIndex
CREATE INDEX "verification_requests_business_id_status_created_at_idx" ON "verification_requests"("business_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "verification_requests_merchant_account_id_submitted_referen_idx" ON "verification_requests"("merchant_account_id", "submitted_reference");

-- CreateIndex
CREATE INDEX "verification_requests_requested_by_user_id_idx" ON "verification_requests"("requested_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_requests_business_id_idempotency_key_key" ON "verification_requests"("business_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "verification_results_request_id_key" ON "verification_results"("request_id");

-- CreateIndex
CREATE INDEX "verification_results_status_created_at_idx" ON "verification_results"("status", "created_at");

-- CreateIndex
CREATE INDEX "verification_results_transaction_id_idx" ON "verification_results"("transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_duplicates_request_id_key" ON "payment_duplicates"("request_id");

-- CreateIndex
CREATE INDEX "payment_duplicates_business_id_detected_at_idx" ON "payment_duplicates"("business_id", "detected_at");

-- CreateIndex
CREATE INDEX "payment_duplicates_existing_transaction_id_idx" ON "payment_duplicates"("existing_transaction_id");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_merchant_account_id_fkey" FOREIGN KEY ("merchant_account_id") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_merchant_account_id_fkey" FOREIGN KEY ("merchant_account_id") REFERENCES "merchant_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_results" ADD CONSTRAINT "verification_results_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "verification_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_results" ADD CONSTRAINT "verification_results_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_duplicates" ADD CONSTRAINT "payment_duplicates_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_duplicates" ADD CONSTRAINT "payment_duplicates_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "verification_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_duplicates" ADD CONSTRAINT "payment_duplicates_existing_transaction_id_fkey" FOREIGN KEY ("existing_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
