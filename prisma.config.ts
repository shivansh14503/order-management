import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // The Prisma CLI (migrate, seed, studio) uses DIRECT_URL when it is set.
  // On Supabase the app's DATABASE_URL is the transaction pooler (port 6543),
  // which can't run migrations; DIRECT_URL is the session pooler (port 5432).
  datasource: {
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
