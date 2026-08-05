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
      {/* The hint sits below the input, not under the label: two fields side by
          side must line up whether or not one of them has a hint. */}
      <div className="mt-2">{children}</div>
      {hint && <p className="mt-1 text-sm text-hiljainen">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-sm text-varoitus">
          {error}
        </p>
      )}
    </div>
  );
}
