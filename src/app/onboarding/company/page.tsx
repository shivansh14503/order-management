import type { Metadata } from "next";
import { SetupShell, SideCard, SideList } from "@/components/onboarding/setup-shell";
import { joinAddress, type CompanyValues } from "@/lib/onboarding";
import type { SetupCustomer } from "@/lib/onboarding-data";
import { draftFor, openStep } from "@/lib/onboarding-page";
import { partyAddresses } from "@/lib/party";
import { CompanyForm } from "./company-form";

export const metadata: Metadata = { title: "Company details" };

export default async function CompanyStep() {
  const { setup, fixing } = await openStep("company");
  const note = setup.customer.checks.find((c) => c.item === "company")?.note;
  return (
    <SetupShell
      step="company"
      reached={setup.customer.setupStep}
      fixing={fixing}
      checkFirst={setup.settings.opening === "check"}
      side={
        <>
          {fixing && note ? (
            <SideCard title="What to fix">
              <p>“{note}”</p>
            </SideCard>
          ) : (
            <SideCard title="Keep these ready">
              <SideList
                items={[
                  { title: "GSTIN or PAN", text: "And the GST certificate or PAN card as a PDF" },
                  { title: "FSSAI number", text: "And the certificate, if you have one" },
                  { title: "Any other company PDFs", text: "Company registration, trademark" },
                ]}
              />
            </SideCard>
          )}
          <p className="px-2 text-sm text-ink/75">Your answers save as you go. Log out any time and carry on later.</p>
        </>
      }
    >
      <CompanyForm initial={{ ...savedValues(setup.customer), ...draftFor(setup, "company") }} fixing={fixing} />
    </SetupShell>
  );
}

function savedValues(c: SetupCustomer): CompanyValues {
  const { billing, shipping } = partyAddresses(c.addresses);
  const same = !shipping || billing?.id === shipping.id;
  const ship = same ? null : shipping;
  return {
    companyName: c.companyName,
    businessType: c.businessType ?? "",
    contactName: c.contactName ?? "",
    phone: c.phone ?? "",
    whatsapp: c.whatsappOptIn ? "yes" : "no",
    email: c.email ?? "",
    hasGstin: c.hasGstin === false ? "no" : "yes",
    gstin: c.gstin ?? "",
    pan: c.hasGstin === false ? (c.pan ?? "") : "",
    bill_name: billing?.name ?? "",
    bill_address: billing ? joinAddress(billing) : "",
    bill_state: billing?.state ?? "",
    bill_city: billing?.city ?? "",
    bill_pincode: billing?.pincode ?? "",
    shipSame: same ? "yes" : "no",
    ship_name: ship?.name ?? "",
    ship_address: ship ? joinAddress(ship) : "",
    ship_state: ship?.state ?? "",
    ship_city: ship?.city ?? "",
    ship_pincode: ship?.pincode ?? "",
  };
}
