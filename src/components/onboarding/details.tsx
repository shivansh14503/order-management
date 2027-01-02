import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { BUSINESS_TYPES, fileSize } from "@/lib/onboarding";
import type { SetupCustomer, SetupFile } from "@/lib/onboarding-data";
import { partyAddresses } from "@/lib/party";
import { formatPhone } from "@/lib/validate";

/** A list of label and value pairs. Empty values are left out. */
export function DetailList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[100px_minmax(0,1fr)] content-start gap-x-2.5 gap-y-1.5 text-[15px]">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink/70">{label}</dt>
            <dd className="[overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

type Place = { name: string | null; line1: string; line2: string | null; city: string; state: string; pincode: string };

function PlaceText({ place }: { place: Place }) {
  return (
    <>
      {place.name ? <span className="block">{place.name}</span> : null}
      <span className="block">{[place.line1, place.line2].filter(Boolean).join(", ")}</span>
      <span className="block">
        {place.city}, {place.state} {place.pincode}
      </span>
    </>
  );
}

/** The company step as it was filled in, for the partner's review and the team's check. */
export function CompanyDetails({ customer: c }: { customer: SetupCustomer }) {
  const { billing, shipping } = partyAddresses(c.addresses);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <DetailList
        rows={[
          ["Company", c.companyName],
          ["Business type", c.businessType ? BUSINESS_TYPES[c.businessType] : null],
          ["GSTIN", c.gstin ?? (c.hasGstin === false ? "No GSTIN" : null)],
          ["PAN", c.pan],
          ["Contact", c.contactName],
          ["Mobile", c.phone ? `${formatPhone(c.phone)}${c.whatsappOptIn ? " (WhatsApp on)" : ""}` : null],
          ["Email", c.email],
        ]}
      />
      <DetailList
        rows={[
          ["Bill to", billing ? <PlaceText place={billing} /> : null],
          ["Ship to", shipping ? shipping.id === billing?.id ? "Same as bill to" : <PlaceText place={shipping} /> : null],
        ]}
      />
    </div>
  );
}

export function FileLinks({ files }: { files: SetupFile[] }) {
  return (
    <ul className="text-[15px]">
      {files.map((f) => (
        <li key={f.id} className="flex min-h-8 items-center gap-2">
          <FileText className="size-[18px] shrink-0 text-ocean" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <a href={`/api/files/${f.fileKey}`} target="_blank" rel="noreferrer" className="text-ocean underline underline-offset-[3px]">
              {f.fileName}
            </a>{" "}
            <span className="text-sm text-ink/70">{fileSize(f.sizeBytes)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
