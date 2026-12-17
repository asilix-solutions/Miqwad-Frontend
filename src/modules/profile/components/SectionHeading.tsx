/**
 * @file SectionHeading.tsx
 *
 * Title row of an account-page section: a small tinted icon, the section
 * title and an optional inline-end action (e.g. "Edit").
 */

import type { ReactNode } from "react";

interface SectionHeadingProps {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
}

export function SectionHeading({ icon, title, action }: SectionHeadingProps) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-brand-50)] text-[var(--color-brand-orange)]"
          aria-hidden
        >
          {icon}
        </span>
        <h2 className="truncate text-sm font-semibold text-[var(--color-ink-body)]">{title}</h2>
      </div>
      {action}
    </div>
  );
}
