/** General / dealers only as two radio cards, and who gains or loses the product. */
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Globe, Store } from "lucide-react";
import { cn } from "@shared/lib/utils";
import { PRODUCT_SCOPES, type ProductScope } from "../lib/productBoard";

interface FieldProps {
  value: ProductScope;
  onChange: (scope: ProductScope) => void;
  disabled: boolean;
  labelledBy: string;
}

export function ProductScopeField({ value, onChange, disabled, labelledBy }: FieldProps) {
  const { t, i18n } = useTranslation();
  return (
    <RadioGroupPrimitive.Root
      dir={i18n.dir()}
      value={value}
      onValueChange={(next) => onChange(next as ProductScope)}
      disabled={disabled}
      aria-labelledby={labelledBy}
      className="grid gap-3 sm:grid-cols-2"
    >
      {PRODUCT_SCOPES.map((scope) => {
        const Icon = scope === "general" ? Globe : Store;
        return (
          <RadioGroupPrimitive.Item
            key={scope}
            value={scope}
            className={cn(
              "group flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border-2 p-3.5 text-start transition-colors",
              "border-[var(--color-divider)] hover:border-[var(--color-ink-300)]",
              "data-[state=checked]:border-[var(--color-brand-blue)] data-[state=checked]:bg-[var(--color-navy-50)]",
              "disabled:cursor-not-allowed disabled:opacity-70",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "mt-0.5 size-4.5 shrink-0",
                scope === "general"
                  ? "text-[var(--color-brand-blue)]"
                  : "text-[var(--color-brand-600)]",
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[var(--color-ink-body)]">
                {t(`dealerProducts.form.${scope}Option`)}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-[var(--color-muted)]">
                {t(`dealerProducts.form.${scope}Description`)}
              </span>
            </span>
            <span
              aria-hidden
              className="mt-0.5 size-4.5 shrink-0 rounded-full border-2 border-[var(--color-ink-300)] group-data-[state=checked]:border-[5px] group-data-[state=checked]:border-[var(--color-brand-blue)]"
            />
          </RadioGroupPrimitive.Item>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}

const PROVIDERS = ["dealers", "workshops", "salvage"] as const;

function sees(provider: (typeof PROVIDERS)[number], scope: ProductScope): boolean {
  return scope === "general" || provider === "dealers";
}

function Visibility({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  const Icon = visible ? Eye : EyeOff;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        visible ? "text-[var(--color-success-500)]" : "text-[var(--color-danger-600)]",
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {t(visible ? "dealerProducts.impact.visible" : "dealerProducts.impact.hidden")}
    </span>
  );
}

/** Before/after of the unsaved type change. */
export function ScopeImpact({ from, to }: { from: ProductScope; to: ProductScope }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-brand-200)] bg-[var(--color-brand-50)]">
      <table className="w-full text-xs">
        <caption className="px-3.5 pt-3 pb-1 text-start text-sm font-semibold text-[var(--color-ink-body)]">
          {t("dealerProducts.impact.title")}
        </caption>
        <thead>
          <tr className="text-[var(--color-muted)]">
            {(["provider", "now", "after"] as const).map((column) => (
              <th key={column} scope="col" className="px-3.5 py-2 text-start font-medium">
                {t(`dealerProducts.impact.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PROVIDERS.map((provider) => (
            <tr key={provider} className="border-t border-[var(--color-brand-100)]">
              <th scope="row" className="px-3.5 py-2 text-start font-semibold">
                {t(`dealerProducts.impact.${provider}`)}
              </th>
              <td className="px-3.5 py-2">
                <Visibility visible={sees(provider, from)} />
              </td>
              <td className="px-3.5 py-2">
                <Visibility visible={sees(provider, to)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
