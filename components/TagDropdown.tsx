"use client";

import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  options: { id: number; label: string }[];
  selected: number[];
  onChange: (ids: number[]) => void;
  max?: number;
};

export default function TagDropdown({ options, selected, onChange, max = 3 }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const chosen = options.filter((o) => selected.includes(o.id));
  const full = chosen.length >= max;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const toggle = (id: number) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div ref={root}>
      <div className="rounded-lg border border-ink/20 bg-surface p-2">
        {chosen.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-1">
            {chosen.map((o) => (
              <li key={o.id} className="flex items-center rounded-full bg-brand/20 pl-3 text-sm">
                {o.label}
                <button type="button" onClick={() => toggle(o.id)} aria-label={`${o.label} başlığını kaldır`} className="p-1.5">
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between py-1 text-sm">
          <span>Başlık seçin ({chosen.length}/{max})</span>
          <ChevronDown size={18} className={open ? "rotate-180" : ""} />
        </button>
      </div>
      {open && (
        <ul className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-ink/20 bg-surface">
          {options.map((o) => {
            const checked = selected.includes(o.id);
            const disabled = !checked && full;
            return (
              <li key={o.id}>
                <label className={`flex items-center gap-3 px-3 py-2.5 text-sm ${disabled ? "opacity-40" : "cursor-pointer hover:bg-page"}`}>
                  <input type="checkbox" className="size-4 accent-brand" checked={checked} disabled={disabled} onChange={() => toggle(o.id)} />
                  {o.label}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
