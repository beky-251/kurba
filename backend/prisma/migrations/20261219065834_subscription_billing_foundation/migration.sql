-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "BillingPaymentStatus" AS ENUM ('PENDING_REVIEW', 'CONFIRMED', 'REJECTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "BillingPaymentMethod" AS ENUM ('BANK_TRANSFER', 'TELEBIRR_MANUAL', 'CASH', 'OTHER');

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "price_monthly_minor" BIGINT,
    "price_yearly_minor" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "max_branches" INTEGER,
    "max_staff" INTEGER,
    "max_monthly_verifications" INTEGER,
    "trial_days" INTEGER NOT NULL DEFAULT 7,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
    "billing_interval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "amount_minor" BIGINT,
    "trial_start_at" TIMESTAMPTZ(6),
    "trial_end_at" TIMESTAMPTZ(6),
    "current_period_start" TIMESTAMPTZ(6),
    "current_period_end" TIMESTAMPTZ(6),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "canceled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_payments" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "method" "BillingPaymentMethod" NOT NULL,
    "status" "BillingPaymentStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reference" VARCHAR(255),
    "notes" VARCHAR(1000),
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "billing_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- CreateIndex
CREATE INDEX "subscription_plans_is_active_sort_order_idx" ON "subscription_plans"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "subscriptions_business_id_status_created_at_idx" ON "subscriptions"("business_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "subscriptions_plan_id_status_idx" ON "subscriptions"("plan_id", "status");

-- CreateIndex
CREATE INDEX "subscriptions_status_current_period_end_idx" ON "subscriptions"("status", "current_period_end");

-- CreateIndex
CREATE INDEX "billing_payments_subscription_id_status_created_at_idx" ON "billing_payments"("subscription_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "billing_payments_reviewed_by_user_id_reviewed_at_idx" ON "billing_payments"("reviewed_by_user_id", "reviewed_at");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Billing data integrity constraints
ALTER TABLE "subscription_plans"
ADD CONSTRAINT "subscription_plans_prices_nonnegative_check"
CHECK (
    ("price_monthly_minor" IS NULL OR "price_monthly_minor" >= 0)
    AND ("price_yearly_minor" IS NULL OR "price_yearly_minor" >= 0)
);

ALTER TABLE "subscription_plans"
ADD CONSTRAINT "subscription_plans_limits_nonnegative_check"
CHECK (
    ("max_branches" IS NULL OR "max_branches" >= 0)
    AND ("max_staff" IS NULL OR "max_staff" >= 0)
    AND ("max_monthly_verifications" IS NULL OR "max_monthly_verifications" >= 0)
    AND "trial_days" BETWEEN 0 AND 365
);

ALTER TABLE "subscriptions"
ADD CONSTRAINT "subscriptions_amount_nonnegative_check"
CHECK ("amount_minor" IS NULL OR "amount_minor" >= 0);

ALTER TABLE "billing_payments"
ADD CONSTRAINT "billing_payments_amount_positive_check"
CHECK ("amount_minor" > 0);
