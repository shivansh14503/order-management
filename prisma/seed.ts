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
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_TEMPLATES } from "../src/lib/notify-events";
import { defaultZone } from "../src/lib/sizes";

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

// The fruits on snobite.in (scraped 2026-12), with the shop's own descriptions and
// pack shots (prisma/seed-images). Only Banana's rate is real. The others are
// added without a rate and hidden from partners until the admin sets one,
// unless SEED_PLACEHOLDER_PRODUCTS=true (test data) gives them made-up rates.
const FRUITS = [
  { name: "Pineapple", image: "pineapple", sort: 1, placeholderRate: 1300, description: "Pineapples make for a deliciously sweet, healthy and convenient, anytime-snack!" },
  { name: "Mango", image: "mango", sort: 2, placeholderRate: 1400, description: "King of all Indian Fruits - MANGO! Get delicious tasting Mangoes all year round." },
  { name: "Orange", image: "orange", sort: 3, placeholderRate: 1500, description: "Oranges make for a juicy and healthy daily fix!" },
  { name: "Strawberry", image: "strawberry", sort: 4, placeholderRate: 1800, description: "A quick, healthy and tasty snack with the crunch of fresh berry seeds." },
  { name: "Kiwi", image: "kiwi", sort: 5, placeholderRate: 1600, description: "Kiwis make for a delicious, sweet, tangy, healthy, and convenient snack!" },
  { name: "Jackfruit", image: "jackfruit", sort: 6, placeholderRate: 1300, description: "Jackfruits make for a healthy and convenient, anytime-snack! No Mess, No Muss!" },
  { name: "Banana", image: "banana", sort: 7, realRate: 1200, description: "Bananas made even more convenient, crispy, and delicious!" },
  { name: "Apple", image: "apple", sort: 8, placeholderRate: 1500, description: "Apples make for a delicious, healthy and convenient, anytime-snack!" },
  { name: "Chatpata Candy", image: "chatpata", sort: 9, placeholderRate: 1500, description: "Assorted fruity flavours: tangy and sweet fruit-based candy." },
];

async function seedProductImage(productId: string, image: string) {
  const data = new Uint8Array(await readFile(path.join(process.cwd(), "prisma", "seed-images", `${image}.jpg`)));
  await db.productImage.upsert({ where: { productId }, update: { data, mime: "image/jpeg" }, create: { productId, data, mime: "image/jpeg" } });
  await db.product.update({ where: { id: productId }, data: { imageUpdatedAt: new Date() } });
}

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

  const placeholders = process.env.SEED_PLACEHOLDER_PRODUCTS === "true";
  for (const fruit of FRUITS) {
    const existing = await db.product.findUnique({ where: { name: fruit.name } });
    if (existing) {
      // Fill in what an earlier install lacks; never overwrite the admin's edits.
      if (!existing.description) await db.product.update({ where: { id: existing.id }, data: { description: fruit.description } });
      if (!existing.imageUpdatedAt) await seedProductImage(existing.id, fruit.image);
      continue;
    }
    const ratePerKg = fruit.realRate ?? (placeholders ? fruit.placeholderRate : undefined);
    // Bulk rates are unknown, so they're only seeded with the test placeholders.
    const bulk = placeholders && ratePerKg ? { bulkRates: { create: { ratePerKgPaise: ratePerKg * 90, effectiveFrom: FROM } } } : {};
    const created = await db.product.create({
      data: {
        name: fruit.name,
        description: fruit.description,
        sortOrder: fruit.sort,
        // No rate yet: added for the admin to complete, hidden from partners.
        active: ratePerKg != null,
        ...(ratePerKg != null
          ? {
              rates: { create: { ratePerKgPaise: ratePerKg * 100, effectiveFrom: FROM } },
              fills: { create: PACKS.map((p) => ({ pouchId: pouchIds[p.code], fillGrams: p.fill })) },
            }
          : {}),
        ...bulk,
      },
    });
    await seedProductImage(created.id, fruit.image);
    console.log(`  + product ${fruit.name}${ratePerKg != null ? "" : " (no rate yet, hidden)"}`);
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
