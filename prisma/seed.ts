/**
 * Seeds masters, payment terms, message templates and the first admin.
 * Safe to run more than once: anything that already exists is left as is.
 *
 *   npm run db:seed
 *
 * Deploys run it with --if-configured, which skips the user part quietly
 * when the seed variables are not set.
 *
 * Only Banana's rate (Rs. 1,200 / kg) is a real number. Other fruits are added
 * only when SEED_PLACEHOLDER_PRODUCTS=true, with made-up rates for testing.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_TEMPLATES } from "../src/lib/notify-events";
import { defaultZone } from "../src/lib/sizes";
import { defaultImageFor } from "../src/lib/product-images";

const zoneColumns = (z: { x: number; y: number; w: number; h: number }) => ({ zoneX: z.x, zoneY: z.y, zoneW: z.w, zoneH: z.h });

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const FROM = new Date("2026-01-01T00:00:00+05:30");

// Pouch, label and shipping rates per pouch from the business owner.
const PACKS = [
  { code: "4x6", w: 4, h: 6, label: { code: "2x4", w: 2, h: 4, rate: 350 }, pouch: 500, ship: 150, fill: 15, sort: 1 },
  { code: "6x8", w: 6, h: 8, label: { code: "4x6", w: 4, h: 6, rate: 550 }, pouch: 700, ship: 200, fill: 25, sort: 2 },
  { code: "12x18", w: 12, h: 18, label: { code: "8x12", w: 8, h: 12, rate: 850 }, pouch: 900, ship: 350, fill: 50, sort: 3 },
];

const REAL_PRODUCTS = [{ name: "Banana", pastel: "banana", ratePerKg: 1200, sort: 7 }];
const PLACEHOLDER_PRODUCTS = [
  { name: "Pineapple", pastel: "pineapple", ratePerKg: 1300, sort: 1 },
  { name: "Mango", pastel: "mango", ratePerKg: 1400, sort: 2 },
  { name: "Orange", pastel: "orange", ratePerKg: 1500, sort: 3 },
  { name: "Strawberry", pastel: "strawberry", ratePerKg: 1800, sort: 4 },
  { name: "Kiwi", pastel: "kiwi", ratePerKg: 1600, sort: 5 },
  { name: "Jackfruit", pastel: "kiwi", ratePerKg: 1300, sort: 6 },
  { name: "Apple", pastel: "apple", ratePerKg: 1500, sort: 8 },
];

async function seedMasters() {
  console.log("Seeding masters…");
  const pouchIds: Record<string, string> = {};
  for (const p of PACKS) {
    const label = await db.labelSpec.upsert({
      where: { code: p.label.code },
      update: {},
      create: { code: p.label.code, widthIn: p.label.w, heightIn: p.label.h, rates: { create: { ratePaise: p.label.rate, effectiveFrom: FROM } } },
    });
    const pouch = await db.pouch.upsert({
      where: { code: p.code },
      update: {},
      create: {
        code: p.code,
        widthIn: p.w,
        heightIn: p.h,
        labelSpecId: label.id,
        // Label area on the pouch face, from the label and pouch sizes.
        ...zoneColumns(defaultZone({ widthIn: p.w, heightIn: p.h }, { widthIn: p.label.w, heightIn: p.label.h })),
        sortOrder: p.sort,
        rates: { create: { ratePaise: p.pouch, effectiveFrom: FROM } },
        shippingRates: { create: { ratePaise: p.ship, effectiveFrom: FROM } },
      },
    });
    pouchIds[p.code] = pouch.id;
  }

  const products = [
    ...REAL_PRODUCTS,
    ...(process.env.SEED_PLACEHOLDER_PRODUCTS === "true" ? PLACEHOLDER_PRODUCTS : []),
  ];
  for (const prod of products) {
    const exists = await db.product.findUnique({ where: { name: prod.name } });
    if (exists) continue;
    // Bulk rates are unknown, so they're only seeded with the test placeholders.
    const bulk = process.env.SEED_PLACEHOLDER_PRODUCTS === "true" ? { bulkRates: { create: { ratePerKgPaise: prod.ratePerKg * 90, effectiveFrom: FROM } } } : {};
    await db.product.create({
      data: {
        name: prod.name,
        pastel: prod.pastel,
        imageUrl: defaultImageFor(prod.name),
        sortOrder: prod.sort,
        rates: { create: { ratePerKgPaise: prod.ratePerKg * 100, effectiveFrom: FROM } },
        ...bulk,
        fills: { create: PACKS.map((p) => ({ pouchId: pouchIds[p.code], fillGrams: p.fill })) },
      },
    });
    console.log(`  + product ${prod.name}`);
  }

  const terms = [
    { name: "100% advance", type: "ADVANCE" as const, advancePct: 100, isDefault: true },
    { name: "50% advance, balance before dispatch", type: "SPLIT" as const, advancePct: 50 },
    { name: "Credit, 30 days", type: "CREDIT" as const, advancePct: 0, creditDays: 30 },
  ];
  for (const t of terms) {
    await db.paymentTerm.upsert({ where: { name: t.name }, update: {}, create: t });
  }

  for (const t of DEFAULT_TEMPLATES) {
    await db.notificationTemplate.upsert({
      where: { event_channel_audience: { event: t.event, channel: t.channel, audience: t.audience } },
      update: {},
      create: t,
    });
  }
}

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

async function seedUsers() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    if (process.argv.includes("--if-configured")) {
      console.log("No SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD set, skipping users.");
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
    const term = await db.paymentTerm.findUnique({ where: { name: "50% advance, balance before dispatch" } });
    const existing = await db.customer.findFirst({ where: { companyName: "Demo Partner Foods" } });
    const customer =
      existing ??
      (await db.customer.create({
        data: {
          companyName: "Demo Partner Foods",
          contactName: "Demo Partner",
          email: partnerEmail,
          paymentTermId: term?.id,
          brands: { create: [{ name: "Demo Crunch" }] },
          addresses: {
            create: [{ label: "Warehouse", line1: "Plot 12, Sector 18", city: "Gurugram", state: "Haryana", pincode: "122015", isDefault: true }],
          },
        },
      }));
    await upsertUser({
      email: partnerEmail,
      password: partnerPassword,
      name: "Demo Partner",
      role: "CUSTOMER",
      customerId: customer.id,
    });
  }
}

async function main() {
  await seedMasters();
  await seedUsers();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
