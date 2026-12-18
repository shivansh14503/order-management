/**
 * Seeds the first admin (and optionally a demo partner) from environment
 * variables. Safe to run more than once: existing users are left untouched.
 *
 *   npm run db:seed
 *
 * Deploys run it with --if-configured, which skips quietly when the seed
 * variables are not set.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function upsertUser(input: {
  email: string;
  password: string;
  name: string;
  role: "ADMIN" | "STAFF" | "CUSTOMER";
  customerId?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`  = ${email} already exists, left as is`);
    return existing;
  }
  if (input.password.length < 10) throw new Error(`Password for ${email} must be at least 10 characters`);
  const user = await db.user.create({
    data: {
      email,
      name: input.name,
      role: input.role,
      customerId: input.customerId,
      passwordHash: await bcrypt.hash(input.password, 12),
    },
  });
  console.log(`  + ${input.role.toLowerCase()} ${email}`);
  return user;
}

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    if (process.argv.includes("--if-configured")) {
      console.log("No SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD set, skipping seed.");
      return;
    }
    throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env before seeding");
  }
  console.log("Seeding users…");
  await upsertUser({
    email: adminEmail,
    password: adminPassword,
    name: process.env.SEED_ADMIN_NAME || "SnoBite Admin",
    role: "ADMIN",
  });

  const partnerEmail = process.env.SEED_DEMO_PARTNER_EMAIL;
  const partnerPassword = process.env.SEED_DEMO_PARTNER_PASSWORD;
  if (partnerEmail && partnerPassword) {
    const existing = await db.customer.findFirst({ where: { companyName: "Demo Partner Foods" } });
    const customer = existing ?? (await db.customer.create({ data: { companyName: "Demo Partner Foods" } }));
    await upsertUser({
      email: partnerEmail,
      password: partnerPassword,
      name: "Demo Partner",
      role: "CUSTOMER",
      customerId: customer.id,
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
