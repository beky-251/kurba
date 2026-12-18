-- CreateEnum
CREATE TYPE "AccountVerificationEvidenceType" AS ENUM ('OFFICIAL_PROVIDER_CHANNEL', 'IN_PERSON_PROVIDER_VERIFICATION', 'AUTHENTICATED_OFFICIAL_DOCUMENT');

-- AlterEnum
ALTER TYPE "MerchantAccountStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "account_verification_records" ADD COLUMN     "evidence_reference" VARCHAR(500),
ADD COLUMN     "evidence_type" "AccountVerificationEvidenceType";
