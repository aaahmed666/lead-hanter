import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const VARIANTS = {
  primary: "bg-pen text-on-pen hover:opacity-90",
  outline: "border border-line bg-sheet hover:bg-muted",
  quiet: "text-soft hover:bg-muted hover:text-ink",
} as const;

/** For toggle buttons that set `aria-pressed`. */
export const pressedClass =
  "aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  loading?: boolean;
  icon?: ReactNode;
}

export const buttonClass = (variant: keyof typeof VARIANTS) =>
  `inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3 font-medium disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0 ${VARIANTS[variant]}`;

export function Button({
  variant = "outline",
  loading,
  icon,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant)} ${className}`}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}
