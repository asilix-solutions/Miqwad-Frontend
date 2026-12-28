import { useTranslation } from "react-i18next";
import { cn } from "@shared/lib/utils";
import { NAME_TYPE_ICON, NAME_TYPES, type NameType } from "../lib/nameTypes";

interface Props {
  value: NameType;
  /** Undefined until the list has loaded. */
  counts: Record<NameType, number> | undefined;
  onChange: (type: NameType) => void;
}

export function NameTypeTabs({ value, counts, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("serviceNames.types.label")} className="flex flex-wrap gap-2.5">
      {NAME_TYPES.map((type) => {
        const Icon = NAME_TYPE_ICON[type];
        const active = type === value;
        return (
          <button
            key={type}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(type)}
            className={cn(
              "flex h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border px-3.5 text-sm font-bold transition-colors sm:px-4",
              type === "general" && "sm:ms-auto",
              active
                ? "border-[var(--color-brand-blue)] bg-[var(--color-brand-blue)] text-white"
                : "border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-ink-body)] hover:bg-[var(--color-navy-50)]",
            )}
          >
            <Icon aria-hidden className="size-4.5 shrink-0" />
            {t(`serviceNames.types.${type}`)}
            {counts && (
              <span className={cn("text-xs", !active && "text-[var(--color-muted)]")}>
                {counts[type]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
