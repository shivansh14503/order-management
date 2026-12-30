import type { Metadata } from "next";
import { SetupShell, SideCard } from "@/components/onboarding/setup-shell";
import { FSSAI_FILE } from "@/lib/onboarding";
import { draftFor, openStep } from "@/lib/onboarding-page";
import { dayIST } from "@/lib/dates";
import { FssaiForm } from "./fssai-form";

export const metadata: Metadata = { title: "FSSAI" };

export default async function FssaiStep() {
  const { setup, fixing } = await openStep("fssai");
  const c = setup.customer;
  const file = c.documents.find((d) => d.kind === FSSAI_FILE);
  const note = c.checks.find((x) => x.item === FSSAI_FILE)?.note;
  const initial = {
    hasFssai: c.hasFssai === false ? "no" : "yes",
    number: c.fssaiNumber ?? "",
    validUntil: c.fssaiValidUntil ? dayIST(c.fssaiValidUntil) : "",
    ...draftFor(setup, "fssai"),
  };
  return (
    <SetupShell
      step="fssai"
      reached={c.setupStep}
      fixing={fixing}
      checkFirst={setup.settings.opening === "check"}
      side={
        <>
          {fixing && note ? (
            <SideCard title="What to fix">
              <p>“{note}”</p>
            </SideCard>
          ) : null}
          <SideCard title="Why we ask">
            <p>Food law asks for your FSSAI number on every pack you sell.</p>
          </SideCard>
        </>
      }
    >
      <FssaiForm
        initial={initial}
        file={file ? { id: file.id, fileKey: file.fileKey, fileName: file.fileName, sizeBytes: file.sizeBytes } : null}
        rule={setup.settings.noFssai}
        fixing={fixing}
      />
    </SetupShell>
  );
}
