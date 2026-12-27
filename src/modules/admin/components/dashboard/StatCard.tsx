import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WidgetError } from "./DashboardWidget";

type StatCardTone = "brand" | "success" | "info" | "neutral";

export interface StatCardProps {
  title: string;
  value: ReactNode;
  /** Short line under the value. */
  hint?: string;
  icon: LucideIcon;
  tone?: StatCardTone;
  isLoading?: boolean;
  isError?: boolean;
  onRetry: () => void;
  /** The section this figure comes from. */
  to: string;
}

const TONE_COLOR: Record<StatCardTone, string> = {
  brand: "var(--color-brand-orange)",
  success: "var(--color-success-500)",
  info: "var(--color-brand-blue)",
  neutral: "var(--color-ink-secondary)",
};

export function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  isLoading = false,
  isError = false,
  onRetry,
  to,
}: StatCardProps) {
  const color = TONE_COLOR[tone];

  return (
    <Card className="relative flex flex-row items-start justify-between gap-3 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-1)] transition-shadow duration-200 focus-within:ring-2 focus-within:ring-[var(--color-brand-blue)]/40 hover:shadow-[var(--shadow-2)]">
      <div
        aria-hidden
        className="absolute inset-y-0 start-0 w-[3px] opacity-60"
        style={{ backgroundColor: color }}
      />

      <div className="flex min-w-0 flex-col text-start">
        {/* The link covers the card; retry sits above it. */}
        <Link
          to={to}
          className="mb-2 text-[13px] font-medium text-[var(--color-muted)] outline-none after:absolute after:inset-0"
        >
          {title}
        </Link>
        {isLoading ? (
          <Skeleton className="h-[28px] w-[80px]" />
        ) : isError ? (
          <WidgetError onRetry={onRetry} />
        ) : (
          <>
            <span className="text-2xl leading-[1.2] font-bold text-[var(--color-ink-body)] tabular-nums">
              {value}
            </span>
            {hint && <span className="mt-1 text-xs text-[var(--color-muted)]">{hint}</span>}
          </>
        )}
      </div>

      <div
        aria-hidden
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
      >
        <Icon className="h-[22px] w-[22px]" />
      </div>
    </Card>
  );
}
