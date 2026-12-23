"use client";

import { useRef, useState } from "react";
import { PhotoInput } from "@/components/masters/photo-input";
import { Input, Label, Select } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";
import { DEFAULT_BACK_ZONE, defaultZone, fromInches, toInches, unitLabel, type SizeUnit } from "@/lib/sizes";

type Zone = { x: number; y: number; w: number; h: number };
type LabelOption = { id: string; code: string; widthIn: number; heightIn: number; size: string };

export type PouchFormValue = {
  code: string;
  type: string;
  unit: SizeUnit;
  widthIn: number | null;
  heightIn: number | null;
  labelSpecId: string;
  zone: Zone | null;
  backZone: Zone | null;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const pct = (n: number) => String(Math.round(n * 1000) / 10);

/**
 * Size, label and print areas of a pouch, with a live drawing of both sides.
 * The label area on the front can be dragged and resized on the drawing; it starts from the
 * label's real size on the pouch.
 */
export function PouchShapeFields({ value, labels, photoUrl, backPhotoUrl }: { value: PouchFormValue; labels: LabelOption[]; photoUrl?: string | null; backPhotoUrl?: string | null }) {
  const [unit, setUnit] = useState<SizeUnit>(value.unit);
  const [width, setWidth] = useState(value.widthIn ? String(fromInches(value.widthIn, value.unit)) : "");
  const [height, setHeight] = useState(value.heightIn ? String(fromInches(value.heightIn, value.unit)) : "");
  const [labelId, setLabelId] = useState(value.labelSpecId || labels[0]?.id || "");
  const [zone, setZone] = useState<Zone | null>(value.zone);
  const [backZone, setBackZone] = useState<Zone>(value.backZone ?? DEFAULT_BACK_ZONE);

  const w = Number(width);
  const h = Number(height);
  const sized = w > 0 && h > 0;
  const label = labels.find((l) => l.id === labelId);
  const fitted = sized && label ? defaultZone({ widthIn: toInches(w, unit), heightIn: toInches(h, unit) }, label) : null;
  // Until the admin moves the area, it follows the pouch and label sizes.
  const shown = zone ?? fitted ?? { x: 0.25, y: 0.3, w: 0.5, h: 0.45 };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Label text={`Width (${unitLabel(unit)})`}>
            <Input name="width" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} required />
          </Label>
          <Label text={`Height (${unitLabel(unit)})`}>
            <Input name="height" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} required />
          </Label>
          <Label text="Measured in">
            <Select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as SizeUnit)}>
              <option value="IN">Inches</option>
              <option value="CM">Centimetres</option>
            </Select>
          </Label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Name (leave empty to use the size)">
            <Input name="code" defaultValue={value.code} maxLength={40} placeholder={sized ? `${w}x${h}${unit === "CM" ? " cm" : ""}` : "4x6"} />
          </Label>
          <Label text="Type (optional)">
            <Input name="type" defaultValue={value.type} maxLength={40} placeholder="Stand-up zip, flat, kraft…" />
          </Label>
        </div>
        <Label text="Label that goes on this pouch">
          <Select
            name="labelSpecId"
            value={labelId}
            onChange={(e) => {
              setLabelId(e.target.value);
              setZone(null);
            }}
            required
          >
            {labels.length === 0 ? <option value="">Add a label size under Labels first</option> : null}
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} ({l.size})
              </option>
            ))}
          </Select>
        </Label>
        <ZoneInputs
          title="Label area on the front (% of the pouch)"
          names={["zoneX", "zoneY", "zoneW", "zoneH"]}
          zone={shown}
          onChange={setZone}
          onReset={fitted ? () => setZone(null) : undefined}
          resetText="Fit to the label's real size"
        />
        <ZoneInputs
          title="Details and MRP area on the back (% of the pouch)"
          names={["backZoneX", "backZoneY", "backZoneW", "backZoneH"]}
          zone={backZone}
          onChange={setBackZone}
          onReset={() => setBackZone(DEFAULT_BACK_ZONE)}
          resetText="Use the usual area"
        />
        <p className="text-sm text-ink/70">Drag a blue box on the drawing to move it, and its corner to resize it.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
        <PouchSide
          side="Front"
          zone={shown}
          onZone={setZone}
          boxText={label ? `${label.code} label` : "Label"}
          note="Partners see their label inside the blue box."
          ratio={sized ? `${w} / ${h}` : "4 / 6"}
          photoUrl={photoUrl}
          inputName="photo"
          removeName="removePhoto"
        />
        <PouchSide
          side="Back"
          zone={backZone}
          onZone={setBackZone}
          boxText="Details and MRP"
          note="The fruit, net weight and the partner's MRP go inside the blue box."
          ratio={sized ? `${w} / ${h}` : "4 / 6"}
          photoUrl={backPhotoUrl}
          inputName="backPhoto"
          removeName="removeBackPhoto"
        />
      </div>
    </div>
  );
}

function ZoneInputs({
  title,
  names,
  zone,
  onChange,
  onReset,
  resetText,
}: {
  title: string;
  names: [string, string, string, string];
  zone: Zone;
  onChange: (z: Zone) => void;
  onReset?: () => void;
  resetText: string;
}) {
  const parts = [
    ["x", "From left"],
    ["y", "From top"],
    ["w", "Width"],
    ["h", "Height"],
  ] as const;
  const setPart = (k: keyof Zone, raw: string) => {
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n)) return;
    onChange({ ...zone, [k]: clamp(n / 100, 0, 1) });
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="px-1 text-xs uppercase tracking-[1px] text-ink/70">{title}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map(([k, text], i) => (
          <Label key={k} text={text}>
            <Input name={names[i]} inputMode="decimal" value={pct(zone[k])} onChange={(e) => setPart(k, e.target.value)} />
          </Label>
        ))}
      </div>
      {onReset ? (
        <button type="button" className="w-fit text-sm text-ocean underline" onClick={onReset}>
          {resetText}
        </button>
      ) : null}
    </fieldset>
  );
}

/** One side of the pouch: its photo (or a drawing) with the area to print in, which can be dragged and resized. */
function PouchSide({
  side,
  zone: shown,
  onZone: setZone,
  boxText,
  note,
  ratio,
  photoUrl,
  inputName,
  removeName,
}: {
  side: "Front" | "Back";
  zone: Zone;
  onZone: (z: Zone) => void;
  boxText: string;
  note: string;
  ratio: string;
  photoUrl?: string | null;
  inputName: string;
  removeName: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const photo = preview ?? (removed ? null : (photoUrl ?? null));
  const face = useRef<HTMLDivElement>(null);
  const lower = side.toLowerCase();

  function drag(e: React.PointerEvent, mode: "move" | "resize") {
    const box = face.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    const start = { px: e.clientX, py: e.clientY, ...shown };
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.px) / box.width;
      const dy = (ev.clientY - start.py) / box.height;
      if (mode === "move") {
        setZone({ ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) });
      } else {
        setZone({ ...start, w: clamp(start.w + dx, 0.05, 1 - start.x), h: clamp(start.h + dy, 0.05, 1 - start.y) });
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
      <figure className="flex flex-col items-center gap-2">
        <div
          ref={face}
          data-testid={`pouch-${lower}`}
          className={cn(
            "relative w-full max-w-[260px] touch-none select-none",
            photo ? "bg-white" : "rounded-b-[18px] border-2 border-ink/25 bg-gradient-to-r from-[#f4f4f2] via-white to-[#e9e9e6]",
          )}
          style={{ aspectRatio: ratio, maxHeight: 420 }}
        >
          {photo ? (
            // Stretched to the pouch's size, exactly as partners see it under their label.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={`Pouch ${lower}`} className="pointer-events-none absolute inset-0 size-full" draggable={false} />
          ) : (
            <>
              <div className="absolute inset-x-0 top-0 h-[7%] border-b-2 border-ink/20 bg-[#e4e4df]" aria-hidden />
              <div className="absolute inset-x-2 top-[12%] border-t-4 border-dashed border-ink/15" aria-hidden />
            </>
          )}
          <div
            data-testid={`${lower}-zone`}
            onPointerDown={(e) => drag(e, "move")}
            className="absolute flex cursor-move items-center justify-center rounded-[6px] border-2 border-dashed border-ocean bg-ocean/10 text-center text-xs text-ocean"
            style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }}
          >
            {boxText}
            <span
              onPointerDown={(e) => {
                e.stopPropagation();
                drag(e, "resize");
              }}
              className="absolute -bottom-1.5 -right-1.5 size-4 cursor-nwse-resize rounded-full border-2 border-white bg-ocean"
              aria-hidden
            />
          </div>
        </div>
        <figcaption className="text-center text-xs text-ink/70">
          <b>{side}.</b> {note}
        </figcaption>
        <PhotoInput
          name={inputName}
          label={photoUrl ? `Replace the ${lower} photo` : `${side} photo (optional)`}
          onPreview={(u) => {
            setPreview(u);
            if (u) setRemoved(false);
          }}
          className="w-full max-w-[300px]"
        />
        <p className="max-w-[300px] text-center text-xs text-ink/70">
          A straight-on photo of the empty pouch&apos;s {lower}, cropped to its edges. Without one, partners see the drawn pouch.
        </p>
        {photoUrl && !preview ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name={removeName} checked={removed} onChange={(e) => setRemoved(e.target.checked)} className="size-4 accent-leaf" /> Remove the photo
          </label>
        ) : null}
      </figure>
  );
}
