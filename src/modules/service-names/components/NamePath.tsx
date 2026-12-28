import { Fragment } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@shared/lib/utils";

/** «تاجر ‹ الفلاتر ‹ فلتر الزيت», the last step in bold. */
export function NamePath({ steps, className }: { steps: string[]; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-1.5", className)}>
      {steps.map((step, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <ChevronRight
              aria-hidden
              className="size-3 shrink-0 text-[var(--color-muted-2)] rtl:rotate-180"
            />
          )}
          <bdi
            className={cn(
              "min-w-0 break-words",
              index === steps.length - 1
                ? "font-bold text-[var(--color-ink-body)]"
                : "text-[var(--color-muted)]",
            )}
          >
            {step}
          </bdi>
        </Fragment>
      ))}
    </span>
  );
}
