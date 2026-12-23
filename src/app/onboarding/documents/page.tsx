import type { Metadata } from "next";
import { SetupShell, SideCard } from "@/components/onboarding/setup-shell";
import { EXTRA_FILE } from "@/lib/onboarding";
import type { SetupFile } from "@/lib/onboarding-data";
import { openStep } from "@/lib/onboarding-page";
import { DocumentsForm, type StoredFile } from "./documents-form";

export const metadata: Metadata = { title: "Documents" };

const stored = ({ id, fileKey, fileName, sizeBytes }: SetupFile): StoredFile => ({ id, fileKey, fileName, sizeBytes });

export default async function DocumentsStep() {
  const { setup } = await openStep("documents");
  const { customer, asked, missing } = setup;
  const rows = asked.map(({ key, name, help, tag }) => {
    const file = customer.documents.find((d) => d.kind === key);
    return { key, name, help, tag, file: file ? stored(file) : null };
  });
  const first = missing.find((m) => m.step === "documents");
  return (
    <SetupShell
      step="documents"
      reached={customer.setupStep}
      checkFirst={setup.settings.opening === "check"}
      side={
        <>
          <SideCard title="Who sees these?">
            <p>Only the SnoBite team that checks your account.</p>
          </SideCard>
          <p className="px-2 text-sm text-ink/75">Your FSSAI certificate comes in the next step.</p>
        </>
      }
    >
      <DocumentsForm rows={rows} extras={customer.documents.filter((d) => d.kind === EXTRA_FILE).map(stored)} blocked={first ? `${first.text} to continue` : null} />
    </SetupShell>
  );
}
