"use client";

import { PURPOSE_LABELS, PURPOSES, type Purpose } from "@/lib/validation";

type Props = {
  value: Purpose | null;
  onChange: (value: Purpose) => void;
};

export default function PurposeSelector({ value, onChange }: Props) {
  return (
    <div role="radiogroup" aria-label="Matkan tarkoitus" className="flex gap-2">
      {PURPOSES.map((purpose) => {
        const selected = value === purpose;
        return (
          <button
            key={purpose}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(purpose)}
            className={`h-12 flex-1 rounded-lg border text-[15px] font-medium transition-colors ${
              selected
                ? "border-viitta bg-viitta text-paperi"
                : "border-muste/15 bg-paperi text-muste"
            }`}
          >
            {PURPOSE_LABELS[purpose]}
          </button>
        );
      })}
    </div>
  );
}
