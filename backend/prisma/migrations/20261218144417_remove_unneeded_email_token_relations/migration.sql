/*
  Warnings:

  - You are about to drop the column `branchId` on the `email_verification_tokens` table. All the data in the column will be lost.
  - You are about to drop the column `businessId` on the `email_verification_tokens` table. All the data in the column will be lost.
  - You are about to drop the column `merchantAccountId` on the `email_verification_tokens` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "email_verification_tokens_branchId_fkey";

-- DropForeignKey
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "email_verification_tokens_businessId_fkey";

-- DropForeignKey
ALTER TABLE "email_verification_tokens" DROP CONSTRAINT "email_verification_tokens_merchantAccountId_fkey";

-- AlterTable
ALTER TABLE "email_verification_tokens" DROP COLUMN "branchId",
DROP COLUMN "businessId",
DROP COLUMN "merchantAccountId";
