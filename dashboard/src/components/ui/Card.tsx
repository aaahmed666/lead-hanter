import type { ReactNode } from "react";

/** The one surface every block of the page sits on. */
export const cardClass = "rounded-xl border border-line bg-sheet shadow-xs";

export const Card = ({ className = "", children }: { className?: string; children: ReactNode }) => (
  <div className={`${cardClass} ${className}`}>{children}</div>
);
