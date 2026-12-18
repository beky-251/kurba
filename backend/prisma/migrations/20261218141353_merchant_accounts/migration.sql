-- CreateEnum
CREATE TYPE "ProviderConnectionStatus" AS ENUM ('NOT_CONNECTED', 'PENDING_AUTHORIZATION', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'REVOKED', 'ERROR');

-- CreateEnum
CREATE TYPE "MerchantAccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REVOKED');

-- CreateTable
CREATE TABLE "providers" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "country_code" CHAR(2) NOT NULL DEFAULT 'ET',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_connections" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "status" "ProviderConnectionStatus" NOT NULL DEFAULT 'NOT_CONNECTED',
    "external_connection_id" VARCHAR(255),
    "encrypted_credentials" BYTEA,
    "credential_key_version" VARCHAR(50),
    "authorized_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "last_verified_at" TIMESTAMPTZ(6),
    "last_error_code" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "provider_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchant_accounts" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID,
    "provider_id" UUID NOT NULL,
    "provider_connection_id" UUID,
    "account_name" VARCHAR(200) NOT NULL,
    "encrypted_account_number" BYTEA,
    "masked_account_number" VARCHAR(50),
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "status" "MerchantAccountStatus" NOT NULL DEFAULT 'PENDING',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "merchant_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "providers_code_key" ON "providers"("code");

-- CreateIndex
CREATE INDEX "providers_country_code_is_active_idx" ON "providers"("country_code", "is_active");

-- CreateIndex
CREATE INDEX "provider_connections_business_id_status_idx" ON "provider_connections"("business_id", "status");

-- CreateIndex
CREATE INDEX "provider_connections_provider_id_status_idx" ON "provider_connections"("provider_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "provider_connections_business_id_provider_id_key" ON "provider_connections"("business_id", "provider_id");

-- CreateIndex
CREATE INDEX "merchant_accounts_business_id_status_idx" ON "merchant_accounts"("business_id", "status");

-- CreateIndex
CREATE INDEX "merchant_accounts_branch_id_status_idx" ON "merchant_accounts"("branch_id", "status");

-- CreateIndex
CREATE INDEX "merchant_accounts_provider_id_status_idx" ON "merchant_accounts"("provider_id", "status");

-- CreateIndex
CREATE INDEX "merchant_accounts_provider_connection_id_idx" ON "merchant_accounts"("provider_connection_id");

-- AddForeignKey
ALTER TABLE "provider_connections" ADD CONSTRAINT "provider_connections_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_connections" ADD CONSTRAINT "provider_connections_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_accounts" ADD CONSTRAINT "merchant_accounts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_accounts" ADD CONSTRAINT "merchant_accounts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_accounts" ADD CONSTRAINT "merchant_accounts_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_accounts" ADD CONSTRAINT "merchant_accounts_provider_connection_id_fkey" FOREIGN KEY ("provider_connection_id") REFERENCES "provider_connections"("id") ON DELETE SET NULL ON UPDATE CASCADE;
