import Link from "next/link";
import type { ReactNode } from "react";

export const CONTAINER = "mx-auto w-full max-w-5xl px-5 sm:px-8";
export const FIELD =
  "min-h-12 w-full rounded-md border border-line bg-sheet px-4 py-2 aria-invalid:border-alert aria-invalid:border-2";
export const primaryClass =
  "inline-flex min-h-12 items-center justify-center rounded-md bg-petrol px-6 font-medium text-sheet hover:bg-petrol-deep disabled:opacity-60";
export const outlineClass =
  "inline-flex min-h-12 items-center justify-center rounded-md border border-petrol bg-sheet px-6 font-medium text-petrol hover:bg-wash";

export const RequestLink = ({ query = "", children }: { query?: string; children: ReactNode }) => (
  <Link href={`/request${query}`} className={primaryClass}>
    {children}
  </Link>
);

interface ChoicesProps<T extends string> {
  name: string;
  label: string;
  value: T | "";
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  error?: string;
}

/** Real radios, so the arrow keys and screen readers work. */
export function Choices<T extends string>({ name, label, value, options, onChange, error }: ChoicesProps<T>) {
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-2 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 items-center rounded-md border border-line bg-sheet px-4 hover:border-petrol has-checked:border-petrol has-checked:bg-petrol has-checked:text-sheet has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-petrol"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError id={`${name}-error`} message={error} />
    </fieldset>
  );
}

export const FieldError = ({ id, message }: { id: string; message?: string }) =>
  message ? (
    <p id={id} className="mt-2 text-alert">
      {message}
    </p>
  ) : null;
