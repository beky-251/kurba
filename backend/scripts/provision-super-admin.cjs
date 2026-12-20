require("dotenv/config");

const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const { PrismaClient } = require("../dist/generated/prisma/client.js");
const { PrismaPg } = require("@prisma/adapter-pg");
const argon2 = require("argon2");

async function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing.");
  }

  const parsed = new URL(databaseUrl);

  if (
    !["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) ||
    parsed.pathname.replace(/^\/+/, "") !== "kurba_dev"
  ) {
    throw new Error("Refusing to run outside the local kurba_dev database.");
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });

  let prisma;

  try {
    const email = (await rl.question("Super Admin email: ")).trim().toLowerCase();
    const firstName = (await rl.question("First name: ")).trim();
    const lastName = (await rl.question("Last name: ")).trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      throw new Error("Invalid email address.");
    }

    if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) {
      throw new Error("First and last names are required (maximum 100 characters each).");
    }

    const password = process.env.KURBA_ADMIN_PASSWORD;

    if (!password || password.length < 12 || password.length > 128) {
      throw new Error("A password of 12–128 characters must be supplied securely.");
    }

    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
    });

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new Error("That email already belongs to an account. No account was changed.");
    }

    console.log("\nProvisioning target:");
    console.log("Database: local kurba_dev");
    console.log("Email:", email);
    console.log("Role: SUPER_ADMIN");
    console.log("Existing accounts will never be promoted.");

    const confirmation = await rl.question(
      '\nType "CREATE SUPER ADMIN" to confirm: '
    );

    if (confirmation !== "CREATE SUPER ADMIN") {
      console.log("Cancelled. No account was created.");
      return;
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
          platformRole: "SUPER_ADMIN",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          platformRole: true,
          status: true,
          emailVerifiedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "SUPER_ADMIN_PROVISIONED",
          targetType: "USER",
          targetId: user.id,
          metadata: {
            method: "LOCAL_ONE_TIME_PROVISIONING",
          },
        },
      });

      return user;
    });

    console.log("\nSUPER ADMIN CREATED:");
    console.log(JSON.stringify(result, null, 2));
  } finally {
    if (prisma) {
      await prisma.$disconnect();
    }

    rl.close();
  }
}

main().catch((error) => {
  console.error("\nPROVISIONING FAILED:", error.message);
  process.exitCode = 1;
});