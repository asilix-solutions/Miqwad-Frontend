/**
 * Adds one or more names to one place: type, parent, names, categories, in that
 * order. Opened from inside the tree, the type and parent are already chosen.
 */
import { useId, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FolderTree, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ProductCategoriesField } from "@modules/dealer-products/components/ProductCategoriesField";
import type { Service, ServiceCategoryRef } from "@modules/services/service.types";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { useToast } from "@shared/components/ui/toastContext";
import { cn } from "@shared/lib/utils";
import { useAddNamesMutation } from "../hooks/useServiceNames";
import {
  filledNames,
  nameProblems,
  resolveNameError,
  takenNames,
  withBlankLine,
} from "../lib/nameForm";
import { ancestorsOf, type NameTree } from "../lib/nameTree";
import {
  ADDABLE_TYPES,
  NAME_TYPE_CODE,
  NAME_TYPE_ICON,
  type AddableType,
  type NameType,
} from "../lib/nameTypes";
import { FieldLabel, NameDialogShell } from "./NameDialogShell";
import { NamePath } from "./NamePath";
import { ParentPicker } from "./ParentPicker";

interface FormValues {
  type: AddableType;
  parentId: number | null;
  names: string[];
  categories: ServiceCategoryRef[];
}

interface Props {
  type: AddableType;
  parentId: number | null;
  services: Service[];
  trees: Record<NameType, NameTree>;
  onClose: () => void;
  onAdded: (type: AddableType, parentId: number | null, ids: number[]) => void;
}

export function AddNamesDialog({ type, parentId, services, trees, onClose, onAdded }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const ids = useId();
  const add = useAddNamesMutation();
  const nameInputs = useRef<(HTMLInputElement | null)[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<ProviderServiceSaveError | null>(null);
  /** Until the admin edits them, the categories follow the chosen parent. */
  const [categoriesEdited, setCategoriesEdited] = useState(false);

  const categoriesOf = (target: AddableType, id: number | null) =>
    (id !== null && trees[target].byId.get(id)?.service.categories) || [];

  const { control, setValue, handleSubmit } = useForm<FormValues>({
    defaultValues: { type, parentId, names: [""], categories: categoriesOf(type, parentId) },
  });
  const values = useWatch({ control }) as FormValues;
  const tree = trees[values.type];
  const taken = useMemo(
    () => takenNames(services, NAME_TYPE_CODE[values.type]),
    [services, values.type],
  );
  const problems = nameProblems(values.names, taken);
  const filled = filledNames(values.names);
  const valid = filled.length > 0 && problems.every((problem) => problem === null);
  const parent = values.parentId === null ? undefined : tree.byId.get(values.parentId);

  const choosePlace = (nextType: AddableType, nextParent: number | null) => {
    setValue("type", nextType);
    setValue("parentId", nextParent);
    if (!categoriesEdited) setValue("categories", categoriesOf(nextType, nextParent));
  };

  const changeName = (index: number, name: string) => {
    const names = values.names.map((item, at) => (at === index ? name : item));
    // Only the last line grows the list; removing a line while it is being retyped would lose focus.
    setValue("names", index === names.length - 1 && name.trim() !== "" ? [...names, ""] : names);
  };
  const removeName = (index: number) => {
    setValue("names", withBlankLine(values.names.filter((_, at) => at !== index)));
    nameInputs.current[index]?.focus();
  };
  const pasteNames = (index: number, event: ClipboardEvent) => {
    const lines = event.clipboardData
      .getData("text")
      .split(/\r?\n/)
      .filter((line) => line.trim());
    if (lines.length < 2) return;
    event.preventDefault();
    lines[0] = values.names[index] + lines[0];
    setValue(
      "names",
      withBlankLine([...values.names.slice(0, index), ...lines, ...values.names.slice(index + 1)]),
    );
  };

  const submit = handleSubmit(async (draft) => {
    if (!valid || add.isPending) return;
    setError(null);
    try {
      const created = await add.mutateAsync({
        names: filled,
        type: NAME_TYPE_CODE[draft.type],
        parentServiceId: draft.parentId,
        categories: draft.categories,
      });
      onAdded(
        draft.type,
        draft.parentId,
        created.map((service) => service.id),
      );
      toast.success(t("serviceNames.form.added", { count: filled.length }));
      onClose();
    } catch (failure) {
      setError(resolveNameError(failure));
    }
  });

  return (
    <NameDialogShell
      title={t("serviceNames.form.addTitle")}
      description={t("serviceNames.form.addHint")}
      submitLabel={t("serviceNames.form.submit", { count: filled.length })}
      canSubmit={valid}
      saving={add.isPending}
      dirty={filled.length > 0}
      pickerOpen={pickerOpen}
      onPickerClose={() => setPickerOpen(false)}
      onSubmit={submit}
      onClose={onClose}
    >
      {error && <ProviderServiceSaveErrorBanner error={error} />}

      <fieldset disabled={add.isPending}>
        <legend className="mb-2 text-sm">
          <span className="font-bold">{t("serviceNames.form.type")}</span>
          <span aria-hidden className="ms-1 text-[var(--color-danger-500)]">
            *
          </span>
          <span className="ms-1.5 text-xs text-[var(--color-muted)]">
            {t("serviceNames.form.typeHint")}
          </span>
        </legend>
        <div className="grid grid-cols-3 gap-2.5">
          {ADDABLE_TYPES.map((option) => {
            const Icon = NAME_TYPE_ICON[option];
            const checked = values.type === option;
            return (
              <label
                key={option}
                className={cn(
                  "has-focus-visible:ring-ring/50 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border px-2 text-sm font-bold transition-colors has-focus-visible:ring-[3px]",
                  checked
                    ? "border-[var(--color-brand-orange)] bg-[var(--color-brand-100)]/40 text-[var(--color-brand-700)]"
                    : "border-[var(--color-divider)] hover:bg-[var(--color-surface-2)]",
                )}
              >
                <input
                  type="radio"
                  name={`${ids}-type`}
                  checked={checked}
                  onChange={() => choosePlace(option, null)}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-4.5 shrink-0" />
                {t(`serviceNames.types.${option}`)}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <FieldLabel id={`${ids}-parent`} hint={t("serviceNames.form.parentHint")}>
          {t("serviceNames.form.parent")}
        </FieldLabel>
        <ParentPicker
          key={values.type}
          tree={tree}
          value={values.parentId}
          onChange={(id) => choosePlace(values.type, id)}
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          disabled={add.isPending}
          labelledBy={`${ids}-parent`}
        />
      </div>

      <div role="group" aria-labelledby={`${ids}-names`}>
        <FieldLabel id={`${ids}-names`} required>
          {t("serviceNames.form.names")}
        </FieldLabel>
        <ul className="space-y-2">
          {values.names.map((name, index) => {
            const problem = problems[index];
            const isLast = index === values.names.length - 1;
            return (
              <li key={index}>
                <div className="relative">
                  <Input
                    ref={(element) => {
                      nameInputs.current[index] = element;
                    }}
                    value={name}
                    autoFocus={index === 0}
                    autoComplete="off"
                    disabled={add.isPending}
                    invalid={problem !== null}
                    aria-label={t("serviceNames.form.nameLabel", { number: index + 1 })}
                    aria-describedby={problem ? `${ids}-name-${index}` : undefined}
                    placeholder={t(
                      index === 0
                        ? "serviceNames.form.namePlaceholder"
                        : "serviceNames.form.anotherName",
                    )}
                    onChange={(event) => changeName(index, event.target.value)}
                    onPaste={(event) => pasteNames(index, event)}
                    onKeyDown={(event) => {
                      // Enter goes to the next line; on the empty last line it submits.
                      if (event.key !== "Enter" || isLast) return;
                      event.preventDefault();
                      nameInputs.current[index + 1]?.focus();
                    }}
                    className="pe-12"
                  />
                  {!isLast && (
                    <button
                      type="button"
                      disabled={add.isPending}
                      onClick={() => removeName(index)}
                      aria-label={t("serviceNames.form.removeName", { name })}
                      className="absolute end-2 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-app-bg)]"
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  )}
                </div>
                {problem && (
                  <p
                    id={`${ids}-name-${index}`}
                    role="alert"
                    className="mt-1 text-xs text-[var(--color-danger-600)]"
                  >
                    {t(`serviceNames.errors.${problem}`)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <FieldLabel
          hint={t(
            parent && !categoriesEdited && values.categories.length > 0
              ? "serviceNames.form.categoryInherited"
              : "serviceNames.form.optional",
          )}
        >
          {t("serviceNames.form.category")}
        </FieldLabel>
        <ProductCategoriesField
          value={values.categories}
          onChange={(categories) => {
            setCategoriesEdited(true);
            setValue("categories", categories);
          }}
          disabled={add.isPending}
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-[var(--radius-sm)] bg-[var(--color-navy-50)] px-4 py-3 text-sm">
        <FolderTree aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--color-brand-blue)]" />
        <span className="shrink-0 font-semibold text-[var(--color-brand-blue)]">
          {t("serviceNames.form.preview")}
        </span>
        <NamePath
          steps={[
            t(`serviceNames.types.${values.type}`),
            ...(parent ? [...ancestorsOf(parent), parent] : []).map((node) => node.service.name),
            filled.length === 1
              ? filled[0]
              : t("serviceNames.form.newNames", { count: filled.length }),
          ]}
        />
      </div>
    </NameDialogShell>
  );
}
