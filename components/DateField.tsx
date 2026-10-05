import { INPUT_CLASS } from "@/components/Field";
import { formatDate } from "@/lib/time";

type Props = {
  id: string;
  /** `YYYY-MM-DD`, or empty. */
  value: string;
  onChange: (value: string) => void;
  /** Shown while empty. */
  placeholder?: string;
  min?: string;
  max?: string;
};

/**
 * A native date input that reads as Finnish. Browsers draw a date field in the
 * phone's own locale — dd/mm/yyyy on an English phone — and no page can change
 * that, `lang="fi"` included. So the native text is made invisible and the date
 * is drawn over it as 5.10.2026. Everything else stays native: the picker, the
 * focus ring, and the `YYYY-MM-DD` value the form works with.
 */
export default function DateField({
  id,
  value,
  onChange,
  placeholder = "pp.kk.vvvv",
  min,
  max,
}: Props) {
  return (
    <div className="relative">
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        // Chrome keeps highlighting the hidden segments unless they go too.
        className={`${INPUT_CLASS} text-transparent [&::-webkit-datetime-edit]:opacity-0`}
      />
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-base ${
          value ? "" : "text-hiljainen"
        }`}
      >
        {value ? formatDate(value) : placeholder}
      </span>
    </div>
  );
}
