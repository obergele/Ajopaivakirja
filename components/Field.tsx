import type { ReactNode } from "react";

/** Shared input chrome. 48px tall and 16px text, so iOS never zooms on focus. */
export const INPUT_CLASS =
  "h-12 w-full rounded-lg border border-muste/15 bg-paperi px-3 text-base";

type Props = {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
};

export default function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: Props) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-sm text-hiljainen">{hint}</p>}
      <div className="mt-2">{children}</div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-varoitus">
          {error}
        </p>
      )}
    </div>
  );
}
