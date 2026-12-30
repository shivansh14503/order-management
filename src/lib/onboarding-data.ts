import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  documentsToAsk,
  EXTRA_FILE,
  FSSAI_FILE,
  fssaiKind,
  whatsMissing,
  type AskedDocument,
  type Missing,
  type PartnerSetup,
} from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";

const include = {
  addresses: { orderBy: { createdAt: "asc" } },
  documents: { orderBy: { createdAt: "asc" } },
  checks: true,
} satisfies Prisma.CustomerInclude;

export type SetupCustomer = Prisma.CustomerGetPayload<{ include: typeof include }>;
export type SetupFile = SetupCustomer["documents"][number];

/** One thing the team checks: the company details, a kind of file, or FSSAI. */
export type SetupItem = { key: string; title: string; detail: string; files: SetupFile[]; check: SetupCustomer["checks"][number] | null };

export type SetupData = {
  customer: SetupCustomer;
  settings: PartnerSetup;
  asked: AskedDocument[];
  missing: Missing[];
  items: SetupItem[];
};

/** Everything about one partner's setup, for their own pages and the team's check page. */
export const getSetup = cache(async (customerId: string): Promise<SetupData | null> => {
  const [customer, settings] = await Promise.all([db.customer.findUnique({ where: { id: customerId }, include }), getPartnerSetup()]);
  if (!customer) return null;
  const files = customer.documents.map((d) => d.kind);
  return {
    customer,
    settings,
    asked: documentsToAsk(settings.documents, customer.hasGstin !== false),
    missing: whatsMissing({ ...customer, hasAddress: customer.addresses.length > 0, files }, settings.documents),
    items: setupItems(customer, settings),
  };
});

function setupItems(c: SetupCustomer, settings: PartnerSetup): SetupItem[] {
  const check = (item: string) => c.checks.find((x) => x.item === item) ?? null;
  const filesOf = (kind: string) => c.documents.filter((d) => d.kind === kind);
  const names = (files: SetupFile[]) => files.map((f) => f.fileName).join(", ");
  const items: SetupItem[] = [
    {
      key: "company",
      title: "Company details",
      detail: [c.companyName, c.gstin ? `GSTIN ${c.gstin}` : c.pan ? `PAN ${c.pan}` : ""].filter(Boolean).join(" · "),
      files: [],
      check: check("company"),
    },
  ];
  // In the order the settings list them, then any kind that has since been removed there.
  const kinds = [...settings.documents.map((d) => d.key), ...c.documents.map((d) => d.kind)];
  for (const kind of new Set(kinds)) {
    if (kind === FSSAI_FILE || kind === EXTRA_FILE) continue;
    const files = filesOf(kind);
    const asked = check(kind)?.result === "FIX";
    if (!files.length && !asked) continue;
    const title = settings.documents.find((d) => d.key === kind)?.name ?? files[0]?.label ?? "Document";
    items.push({ key: kind, title, detail: names(files), files, check: check(kind) });
  }
  const extra = filesOf(EXTRA_FILE);
  if (extra.length) items.push({ key: EXTRA_FILE, title: extra.length === 1 ? "Other file" : "Other files", detail: names(extra), files: extra, check: check(EXTRA_FILE) });
  if (c.hasFssai !== null) {
    const files = filesOf(FSSAI_FILE);
    items.push({
      key: FSSAI_FILE,
      title: "FSSAI",
      detail: c.hasFssai ? [c.fssaiNumber ? `${fssaiKind(c.fssaiNumber)} ${c.fssaiNumber}` : "", names(files)].filter(Boolean).join(" · ") : "Not yet",
      files,
      check: check(FSSAI_FILE),
    });
  }
  return items;
}

/** What a partner may change right now: everything while filling in, then only what the team asked to fix. */
export function mayEdit({ customer, missing }: SetupData, item: string): boolean {
  if (customer.onboarding === "INVITED" || customer.onboarding === "FILLING") return true;
  if (customer.onboarding !== "FIX_ASKED") return false;
  // A fix can bring up something new, like a PAN card once they say they have no GSTIN.
  return customer.checks.some((c) => c.item === item && c.result === "FIX") || missing.some((m) => m.item === item);
}

/** Marks a part the team asked to fix as changed, so it can be sent again. */
export async function markFixed(tx: Prisma.TransactionClient, customerId: string, item: string) {
  await tx.onboardingCheck.updateMany({ where: { customerId, item, result: "FIX" }, data: { fixedAt: new Date() } });
}

export async function logSetup(tx: Prisma.TransactionClient, customerId: string, text: string) {
  await tx.onboardingEvent.create({ data: { customerId, text: text.slice(0, 500) } });
}

export const countWaiting = () => db.customer.count({ where: { onboarding: "SENT" } });
