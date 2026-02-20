"use client";

import { useId, useState } from "react";

type TooltipProps = {
  label: string;
  content: string;
};

export function Tooltip({ label, content }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        aria-describedby={tooltipId}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-zinc-300 text-[10px] font-bold text-zinc-600"
      >
        i
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`absolute left-0 top-6 z-20 w-72 rounded-md border border-zinc-200 bg-white p-2 text-xs text-zinc-700 shadow-lg transition ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        {content}
      </span>
    </span>
  );
}
