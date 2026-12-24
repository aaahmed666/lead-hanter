import type { ReactNode } from "react";

export function PageHeader({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-4">
      <span
        aria-hidden
        className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent [&_svg]:size-6"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}
