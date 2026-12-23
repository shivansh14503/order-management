import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { DEFAULT_PARTNER_SETUP, type PartnerSetup } from "@/lib/onboarding";

const KEY = "partnerSetup";

export const PartnerSetupInput = z.object({
  documents: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z0-9_]{1,40}$/),
        name: z.string().trim().min(1, "Give every document a name").max(80),
        help: z.string().trim().max(160),
        ask: z.enum(["required", "optional", "off"]),
      }),
    )
    .max(20, "You can ask for up to 20 documents"),
  join: z.enum(["open", "invite"]),
  noFssai: z.enum(["hold", "block", "free"]),
  opening: z.enum(["check", "auto"]),
});

/** What partners are asked for and how they join. Edited in Settings, Partner setup. */
export async function getPartnerSetup(): Promise<PartnerSetup> {
  const row = await db.appSetting.findUnique({ where: { key: KEY } });
  return { ...DEFAULT_PARTNER_SETUP, ...((row?.value as Partial<PartnerSetup>) ?? {}) };
}

export async function savePartnerSetup(value: PartnerSetup) {
  await db.appSetting.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
}
