import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { hexToHsv, type Hsv, hsvToHex, isHex } from "../../lib/color";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/slider";

type ColorPickerProps = {
  /** `#RRGGBB`, or null (or anything else) for none yet. */
  value: string | null;
  onChange: (hex: string) => void;
  className?: string;
};

const START: Hsv = { h: 225, s: 80, v: 90 };
const clamp = (value: number) => Math.max(0, Math.min(100, value));
const KEY_STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/**
 * A colour, picked by eye: a square for its shade (saturation across, brightness up) and a strip
 * for its hue. Never `<input type="color">`. It works beside a hex field, which is the precise way
 * in: give both the same value. Drag or use the arrow keys (Shift for bigger steps).
 */
export function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  const { t } = useI18n<SharedKey>();
  // Hue and saturation are kept here: black, white and greys have none to read back from the hex.
  const [hsv, setHsv] = useState<Hsv>(() => (isHex(value) ? hexToHsv(value) : START));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (isHex(value) && value.toUpperCase() !== hsvToHex(hsv)) setHsv(hexToHsv(value));
  }
  const area = useRef<HTMLDivElement>(null);

  const change = (next: Hsv) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setSeen(hex);
    onChange(hex);
  };
  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    change({ h: hsv.h, s: Math.round(clamp(((event.clientX - box.left) / box.width) * 100)), v: Math.round(clamp(100 - ((event.clientY - box.top) / box.height) * 100)) });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const size = event.shiftKey ? 10 : 1;
    change({ h: hsv.h, s: clamp(hsv.s + step[0] * size), v: clamp(hsv.v + step[1] * size) });
  };

  return (
    // The square and the strip are a picture of colour, not text: the same way round in every language.
    <div dir="ltr" className={cn("space-y-4", className)}>
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label={t("ui.colorPicker.shade")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hsv.s}
        aria-valuetext={t("ui.colorPicker.shade.value", { saturation: hsv.s, brightness: hsv.v })}
        className="relative h-44 w-full cursor-crosshair touch-none rounded-lg border border-border outline-none focus-visible:ring-4 focus-visible:ring-ring/50"
        style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)`, backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)" }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          pointAt(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) pointAt(event);
        }}
        onKeyDown={onKeyDown}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
          style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, backgroundColor: hsvToHex(hsv) }}
        />
      </div>
      <Slider
        min={0}
        max={360}
        step={1}
        value={[hsv.h]}
        onValueChange={([h]) => change({ ...hsv, h: h ?? hsv.h })}
        hideRange
        thumbLabel={t("ui.colorPicker.hue")}
        trackClassName="data-[orientation=horizontal]:h-3 bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)]"
      />
    </div>
  );
}
