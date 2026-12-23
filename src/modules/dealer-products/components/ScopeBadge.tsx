import { Globe, Store } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@shared/lib/utils";
import type { ProductScope } from "../lib/productBoard";

const TONE: Record<ProductScope, string> = {
  general: "bg-[var(--color-navy-50)] text-[var(--color-brand-blue)]",
  dealer: "bg-[var(--color-brand-100)]/50 text-[var(--color-brand-700)]",
};

/** Column header / dialog icon of a product type. */
export function ScopeIcon({ scope, className }: { scope: ProductScope; className?: string }) {
  const Icon = scope === "general" ? Globe : Store;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)]",
        TONE[scope],
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

export function ScopeBadge({ scope }: { scope: ProductScope }) {
  const { t } = useTranslation();
  const Icon = scope === "general" ? Globe : Store;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        TONE[scope],
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {t(`dealerProducts.badge.${scope}`)}
    </span>
  );
}
