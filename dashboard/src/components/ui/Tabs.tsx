import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

interface TabsProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; count: string; icon: ReactNode }[];
  /** Id of the element with role="tabpanel" that these tabs change. */
  panelId: string;
  onChange: (value: T) => void;
}

export const tabId = (panelId: string, value: string) => `${panelId}-tab-${value}`;

/** A rounded bar; the active tab is a card, and each tab has an icon (L-009). One line that scrolls sideways on small screens. Arrow keys, Home and End move between tabs. */
export function Tabs<T extends string>({ label, value, options, panelId, onChange }: TabsProps<T>) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const current = options.findIndex((option) => option.value === value);
    const last = options.length - 1;
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === forward) next = current === last ? 0 : current + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      next = current <= 0 ? last : current - 1;
    else return;
    event.preventDefault();
    const option = options[next];
    if (!option) return;
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
    onChange(option.value);
  };

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex gap-0.5 overflow-x-auto rounded-xl border border-line bg-muted p-1.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          id={tabId(panelId, option.value)}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          aria-controls={panelId}
          tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChange(option.value)}
          className="group flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-soft transition-colors hover:bg-sheet/60 hover:text-ink aria-selected:bg-sheet aria-selected:text-accent aria-selected:shadow-sm"
        >
          <span className="inline-flex transition-transform duration-200 group-hover:scale-110">
            {option.icon}
          </span>
          {option.label}
          <span className="font-normal tabular-nums">{option.count}</span>
        </button>
      ))}
    </div>
  );
}
