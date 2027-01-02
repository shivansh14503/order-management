"use client";

import { useRef, useState } from "react";
import { PhotoInput } from "@/components/masters/photo-input";
import { ErrorFor } from "@/components/ui/form-errors";
import { Input, Label, Select } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";
import { DEFAULT_BACK_ZONE, defaultSizeName, defaultZone, displayName, fromInches, toInches, unitLabel, type SizeUnit } from "@/lib/sizes";
import { moveZone, resizeZone, setZonePart, zoneShape, type Corner, type Zone } from "@/lib/zone";

export type PouchFormValue = {
  code: string;
  type: string;
  unit: SizeUnit;
  widthIn: number | null;
  heightIn: number | null;
  label: { code: string; unit: SizeUnit; widthIn: number | null; heightIn: number | null };
  zone: Zone | null;
  backZone: Zone | null;
};

const pct = (n: number) => String(Math.round(n * 1000) / 10);

/**
 * Size, label and print areas of a pouch, with a live drawing of both sides.
 * The label area on the front can be dragged and resized on the drawing; it starts from the
 * label's real size on the pouch and always keeps the label's shape.
 */
export function PouchShapeFields({ value, photoUrl, backPhotoUrl }: { value: PouchFormValue; photoUrl?: string | null; backPhotoUrl?: string | null }) {
  const [unit, setUnit] = useState<SizeUnit>(value.unit);
  const [width, setWidth] = useState(value.widthIn ? String(fromInches(value.widthIn, value.unit)) : "");
  const [height, setHeight] = useState(value.heightIn ? String(fromInches(value.heightIn, value.unit)) : "");
  const [labelUnit, setLabelUnit] = useState<SizeUnit>(value.label.unit);
  const [labelWidth, setLabelWidth] = useState(value.label.widthIn ? String(fromInches(value.label.widthIn, value.label.unit)) : "");
  const [labelHeight, setLabelHeight] = useState(value.label.heightIn ? String(fromInches(value.label.heightIn, value.label.unit)) : "");
  const [labelCode, setLabelCode] = useState(value.label.code);
  const [zone, setZone] = useState<Zone | null>(value.zone);
  const [backZone, setBackZone] = useState<Zone>(value.backZone ?? DEFAULT_BACK_ZONE);

  const w = Number(width);
  const h = Number(height);
  const sized = w > 0 && h > 0;
  const lw = Number(labelWidth);
  const lh = Number(labelHeight);
  const labelSized = lw > 0 && lh > 0;
  const label = labelSized ? { widthIn: toInches(lw, labelUnit), heightIn: toInches(lh, labelUnit) } : null;
  const pouch = { widthIn: toInches(w, unit), heightIn: toInches(h, unit) };
  const fitted = sized && label ? defaultZone(pouch, label) : null;
  const shape = sized && label ? zoneShape(pouch, label) : null;
  // A saved area stays as it is until it's changed, but a new pouch size changes the shape it needs.
  const resized = !!value.widthIn && !!value.heightIn && (w !== fromInches(value.widthIn, value.unit) || h !== fromInches(value.heightIn, value.unit));
  const kept = zone && shape && resized ? setZonePart(zone, "w", zone.w, shape) : zone;
  // Until the admin moves the area, it follows the pouch and label sizes.
  const shown = kept ?? fitted ?? { x: 0.25, y: 0.3, w: 0.5, h: 0.45 };

  /** A different label size starts from its real size on the pouch again, and drops a name that was only the old size. */
  function changeLabel(change: () => void) {
    if (labelSized && labelCode === defaultSizeName(lw, lh, labelUnit)) setLabelCode("");
    change();
    setZone(null);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="flex flex-col gap-4">
        <div className="grid items-start gap-3 sm:grid-cols-3">
          <Label text={`Width (${unitLabel(unit)})`}>
            <Input name="width" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} />
          </Label>
          <Label text={`Height (${unitLabel(unit)})`}>
            <Input name="height" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
          </Label>
          <Label text="Measured in">
            <Select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as SizeUnit)}>
              <option value="IN">Inches</option>
              <option value="CM">Centimetres</option>
            </Select>
          </Label>
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <Label text="Name (leave empty to use the size)">
            <Input name="code" defaultValue={value.code} maxLength={40} placeholder={sized ? `${w}x${h}${unit === "CM" ? " cm" : ""}` : "4x6"} />
          </Label>
          <Label text="Type (optional)">
            <Input name="type" defaultValue={value.type} maxLength={40} placeholder="Stand-up zip, flat, kraft…" />
          </Label>
        </div>
        <fieldset className="flex flex-col gap-3 rounded-field bg-mint-soft p-4">
          <legend className="sr-only">Label that goes on this pouch</legend>
          <p className="font-display text-base" aria-hidden>
            Label that goes on this pouch
          </p>
          <div className="grid items-start gap-3 sm:grid-cols-3">
            <Label text={`Label width (${unitLabel(labelUnit)})`}>
              <Input name="labelWidth" inputMode="decimal" value={labelWidth} onChange={(e) => changeLabel(() => setLabelWidth(e.target.value))} />
            </Label>
            <Label text={`Label height (${unitLabel(labelUnit)})`}>
              <Input name="labelHeight" inputMode="decimal" value={labelHeight} onChange={(e) => changeLabel(() => setLabelHeight(e.target.value))} />
            </Label>
            <Label text="Measured in">
              <Select name="labelUnit" value={labelUnit} onChange={(e) => changeLabel(() => setLabelUnit(e.target.value as SizeUnit))}>
                <option value="IN">Inches</option>
                <option value="CM">Centimetres</option>
              </Select>
            </Label>
          </div>
          <Label text="Label name (leave empty to use the size)">
            <Input name="labelCode" value={labelCode} onChange={(e) => setLabelCode(e.target.value)} maxLength={40} placeholder={labelSized ? defaultSizeName(lw, lh, labelUnit) : "2x4"} />
          </Label>
        </fieldset>
        <ZoneInputs
          title="Label area on the front (% of the pouch)"
          name="zone"
          zone={shown}
          shape={shape}
          onChange={setZone}
          onReset={fitted ? () => setZone(null) : undefined}
          resetText="Fit to the label's real size"
        />
        <ZoneInputs
          title="Details and MRP area on the back (% of the pouch)"
          name="backZone"
          zone={backZone}
          shape={null}
          onChange={setBackZone}
          onReset={() => setBackZone(DEFAULT_BACK_ZONE)}
          resetText="Use the usual area"
        />
        <p className="text-sm text-ink/70">Drag a blue box on the drawing to move it, and its corners to resize it. The label area keeps the shape of the label.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
        <PouchSide
          side="Front"
          zone={shown}
          shape={shape}
          onZone={setZone}
          boxText={labelSized ? `${displayName(labelCode || defaultSizeName(lw, lh, labelUnit))} label` : "Label"}
          note="Partners see their label inside the blue box."
          ratio={sized ? w / h : 4 / 6}
          photoUrl={photoUrl}
          inputName="photo"
          removeName="removePhoto"
        />
        <PouchSide
          side="Back"
          zone={backZone}
          shape={null}
          onZone={setBackZone}
          boxText="Details and MRP"
          note="The fruit, net weight and the partner's MRP go inside the blue box."
          ratio={sized ? w / h : 4 / 6}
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
  name,
  zone,
  shape,
  onChange,
  onReset,
  resetText,
}: {
  title: string;
  name: "zone" | "backZone";
  zone: Zone;
  /** The shape to keep (see zoneShape), or null when width and height are free. */
  shape: number | null;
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
  /** zoneX, zoneY, zoneW, zoneH. */
  const field = (k: keyof Zone) => name + k.toUpperCase();
  // What is being typed, so a field can be emptied or hold "12." before it's a number.
  const [draft, setDraft] = useState<{ part: keyof Zone; text: string } | null>(null);
  const setPart = (k: keyof Zone, raw: string) => {
    setDraft({ part: k, text: raw });
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) return;
    onChange(setZonePart(zone, k, n / 100, shape));
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="px-1 text-xs uppercase tracking-[1px] text-ink/70">{title}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {parts.map(([k, text]) => (
          <Label key={k} text={text}>
            <Input
              data-testid={field(k)}
              inputMode="decimal"
              value={draft?.part === k ? draft.text : pct(zone[k])}
              onChange={(e) => setPart(k, e.target.value)}
              onBlur={() => setDraft(null)}
            />
          </Label>
        ))}
      </div>
      {/* Saved unrounded: rounded values can add up to just over 100% and be refused. */}
      {parts.map(([k]) => (
        <input key={k} type="hidden" name={field(k)} value={(zone[k] * 100).toFixed(4)} />
      ))}
      <ErrorFor name={name} />
      {onReset ? (
        <button type="button" className="w-fit text-sm text-ocean underline" onClick={onReset}>
          {resetText}
        </button>
      ) : null}
    </fieldset>
  );
}

const CORNERS: { corner: Corner; at: string }[] = [
  { corner: "nw", at: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize" },
  { corner: "ne", at: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize" },
  { corner: "sw", at: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize" },
  { corner: "se", at: "bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize" },
];

/** One side of the pouch: its photo (or a drawing) with the area to print in, which can be dragged and resized. */
function PouchSide({
  side,
  zone: shown,
  shape,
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
  shape: number | null;
  onZone: (z: Zone) => void;
  boxText: string;
  note: string;
  /** Width ÷ height of the pouch. */
  ratio: number;
  photoUrl?: string | null;
  inputName: string;
  removeName: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const photo = preview ?? (removed ? null : (photoUrl ?? null));
  const face = useRef<HTMLDivElement>(null);
  const lower = side.toLowerCase();

  // The drag in progress: where the pointer and the area were when it began.
  const drag = useRef<{ pointer: number; px: number; py: number; zone: Zone; corner: Corner | null } | null>(null);

  function startDrag(e: React.PointerEvent<HTMLElement>, corner: Corner | null) {
    e.stopPropagation();
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, px: e.clientX, py: e.clientY, zone: shown, corner };
  }
  function onDrag(e: React.PointerEvent) {
    const d = drag.current;
    const el = face.current;
    if (!d || !el || d.pointer !== e.pointerId) return;
    // Inside the border, which is what the area's percentages are measured from.
    const dx = (e.clientX - d.px) / el.clientWidth;
    const dy = (e.clientY - d.py) / el.clientHeight;
    if (dx === 0 && dy === 0) return;
    setZone(d.corner ? resizeZone(d.zone, d.corner, dx, dy, shape) : moveZone(d.zone, dx, dy));
  }
  function endDrag(e: React.PointerEvent) {
    if (drag.current?.pointer === e.pointerId) drag.current = null;
  }

  return (
      <figure className="flex flex-col items-center gap-2">
        <div
          ref={face}
          data-testid={`pouch-${lower}`}
          className={cn(
            "relative select-none",
            photo ? "bg-white" : "rounded-b-[18px] border-2 border-ink/25 bg-gradient-to-r from-[#f4f4f2] via-white to-[#e9e9e6]",
          )}
          // At most 260 wide and 420 tall, without changing the pouch's shape.
          style={{ aspectRatio: ratio, width: `min(100%, 260px, ${420 * ratio}px)` }}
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
            onPointerDown={(e) => startDrag(e, null)}
            onPointerMove={onDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            className="absolute flex touch-none cursor-move items-center justify-center rounded-[6px] border-2 border-dashed border-ocean bg-ocean/10 text-center text-xs text-ocean"
            style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }}
          >
            <span className="overflow-hidden">{boxText}</span>
            {CORNERS.map(({ corner, at }) => (
              // The dot is small; the area around it that can be grabbed is bigger.
              <span
                key={corner}
                data-testid={`${lower}-${corner}`}
                onPointerDown={(e) => startDrag(e, corner)}
                className={cn("absolute flex size-7 touch-none items-center justify-center", at)}
                aria-hidden
              >
                <span className="size-3.5 rounded-full border-2 border-white bg-ocean" />
              </span>
            ))}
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
