"use client";

import { Check, FileText, Upload } from "lucide-react";
import { useState, useTransition } from "react";
import { FileButton, fileHref, useAttach } from "@/components/onboarding/file-button";
import { FormError } from "@/components/site/form-error";
import { Button, ButtonLink } from "@/components/ui/button";
import { LeafCard } from "@/components/ui/leaf-card";
import { cn } from "@/lib/cn";
import { EXTRA_FILE, fileSize, MAX_EXTRA_FILES } from "@/lib/onboarding";
import { finishDocuments, removeDocument } from "../actions";

export type StoredFile = { id: string; fileKey: string; fileName: string; sizeBytes: number };
export type DocumentRow = { key: string; name: string; help: string; tag: string; file: StoredFile | null };

export function DocumentsForm({ rows, extras, blocked }: { rows: DocumentRow[]; extras: StoredFile[]; blocked: string | null }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <>
      <LeafCard tone="white" className="p-5 sm:p-7">
        <h2 className="text-[25px] text-leaf">2. Documents</h2>
        <p className="mt-1.5 text-[15px] text-ink/75">Attach PDFs, or clear photos in JPG or PNG. Up to 20 MB each.</p>
        <ul className="mt-2 divide-y divide-ink/[0.08]">
          {rows.map((r) => (
            <Row key={r.key} row={r} />
          ))}
        </ul>
        <Extras files={extras} />
      </LeafCard>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={pending || blocked !== null}
          onClick={() =>
            start(async () => {
              const res = await finishDocuments();
              setError(res?.error);
            })
          }
        >
          {pending ? "Saving…" : "Save and continue"}
        </Button>
        <ButtonLink href="/onboarding/company" variant="outline">
          Back
        </ButtonLink>
        {blocked ? (
          <span role="status" className="text-[15px]">
            {blocked}
          </span>
        ) : null}
      </div>
    </>
  );
}

function Row({ row }: { row: DocumentRow }) {
  const { attach, busy, error } = useAttach(row.key);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-[18px]">
      <span className="grid size-11 shrink-0 place-items-center rounded-[16px_6px_16px_6px] bg-mint text-ocean">
        <FileText className="size-[22px]" aria-hidden />
      </span>
      <div className="min-w-0 flex-[1_1_200px]">
        <span className="flex flex-wrap items-center gap-x-2.5">
          <b className="text-base">{row.name}</b>
          <span className="text-[13px] text-ink/70">{row.tag}</span>
        </span>
        {row.file ? <FileName file={row.file} /> : <span className="text-sm text-ink/75">{row.help}</span>}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <span className="flex items-center gap-2">
        {row.file ? <RemoveButton file={row.file} /> : null}
        <FileButton label={row.file ? "Replace" : "Choose file"} accessibleLabel={`${row.file ? "Replace" : "Choose file for"} ${row.name}`} icon={!row.file} busy={busy} onFile={attach} />
      </span>
    </li>
  );
}

function Extras({ files }: { files: StoredFile[] }) {
  const { attach, busy, error } = useAttach(EXTRA_FILE);
  const [over, setOver] = useState(false);
  const full = files.length >= MAX_EXTRA_FILES;
  return (
    <div
      className={cn("mt-3 flex flex-col items-center gap-2.5 rounded-field border-2 border-dashed border-ocean/50 p-6 text-center", over && "bg-mint-soft")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !full && !busy) attach(f);
      }}
    >
      <Upload className="size-[30px] text-ocean" aria-hidden />
      <p className="text-base">Anything else to share? Drop your PDFs here</p>
      {files.length ? (
        <ul className="flex w-full flex-col items-center">
          {files.map((f) => (
            <li key={f.id} className="flex max-w-full flex-wrap items-center justify-center gap-x-2">
              <FileName file={f} />
              <RemoveButton file={f} />
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {full ? <p className="text-sm text-ink/75">That’s the most we can take: {MAX_EXTRA_FILES} files.</p> : <FileButton label={files.length ? "Add another PDF" : "Add a PDF"} accessibleLabel="Add another file" icon={false} busy={busy} onFile={attach} />}
    </div>
  );
}

export function FileName({ file }: { file: StoredFile }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm text-leaf-deep">
      <Check className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <a href={fileHref(file.fileKey)} target="_blank" rel="noreferrer" className="underline-offset-[3px]">
          {file.fileName}
        </a>{" "}
        · {fileSize(file.sizeBytes)}
      </span>
    </span>
  );
}

function RemoveButton({ file }: { file: StoredFile }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Remove ${file.fileName}`}
      onClick={() => start(async () => void (await removeDocument(file.id)))}
      className="min-h-11 px-2 text-sm text-ocean underline underline-offset-[3px] disabled:opacity-50"
    >
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}
