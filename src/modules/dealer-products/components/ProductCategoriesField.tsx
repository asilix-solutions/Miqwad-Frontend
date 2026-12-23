import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import type { ServiceCategoryRef } from "@modules/services/service.types";
import { useAllCategoriesQuery } from "../hooks/useDealerProducts";

interface Props {
  value: ServiceCategoryRef[];
  onChange: (categories: ServiceCategoryRef[]) => void;
  disabled: boolean;
}

export function ProductCategoriesField({ value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const categories = useAllCategoriesQuery();
  const chosen = new Set(value.map((category) => category.id));
  const options = (categories.data ?? [])
    .filter((category) => !chosen.has(category.id))
    .map((category) => ({ value: String(category.id), label: category.name }));

  const add = (id: string) => {
    const category = categories.data?.find((item) => String(item.id) === id);
    if (category) onChange([...value, category]);
  };

  return (
    <div className="space-y-2.5">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((category) => (
            <li
              key={category.id}
              className="flex max-w-full items-center gap-1 rounded-full bg-[var(--color-app-bg)] ps-3 pe-1 text-sm"
            >
              <bdi className="truncate py-1.5">{category.name}</bdi>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(value.filter((item) => item.id !== category.id))}
                aria-label={t("dealerProducts.form.removeCategory", { name: category.name })}
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-divider)] disabled:pointer-events-none"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {categories.isError ? (
        <p className="flex items-center gap-3 text-xs text-[var(--color-danger-600)]">
          {t("dealerProducts.form.categoriesError")}
          <button
            type="button"
            onClick={() => void categories.refetch()}
            className="cursor-pointer font-semibold underline"
          >
            {t("common.retry")}
          </button>
        </p>
      ) : (
        <Combobox
          options={options}
          value={null}
          onValueChange={add}
          loading={categories.isPending}
          disabled={disabled}
          placeholder={t("dealerProducts.form.addCategory")}
          searchPlaceholder={t("dealerProducts.form.searchCategory")}
          emptyText={t("dealerProducts.form.noCategories")}
        />
      )}
    </div>
  );
}
