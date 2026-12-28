/** Renames, re-categorises or moves one name. Its type is shown but never changes here. */
import { useId, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { BellRing } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ProductCategoriesField } from "@modules/dealer-products/components/ProductCategoriesField";
import type { Service } from "@modules/services/service.types";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { useToast } from "@shared/components/ui/toastContext";
import { useNameDetailsQuery, useUpdateNameMutation } from "../hooks/useServiceNames";
import {
  editNameSchema,
  nameChanges,
  nameProblems,
  resolveNameError,
  takenNames,
  type EditNameValues,
} from "../lib/nameForm";
import type { NameNode, NameTree } from "../lib/nameTree";
import { NAME_TYPE_CODE, NAME_TYPE_ICON, type NameType } from "../lib/nameTypes";
import { FieldLabel, NameDialogShell } from "./NameDialogShell";
import { ParentPicker } from "./ParentPicker";

interface Props {
  node: NameNode;
  type: NameType;
  tree: NameTree;
  services: Service[];
  /** «نقل» opens the form with the parent panel already open. */
  moving: boolean;
  onClose: () => void;
  onMoved: (id: number, parentId: number | null) => void;
}

export function EditNameDialog({ node, type, tree, services, moving, onClose, onMoved }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const ids = useId();
  const { service } = node;
  const update = useUpdateNameMutation();
  const details = useNameDetailsQuery(service.id);
  const [pickerOpen, setPickerOpen] = useState(moving);
  const [error, setError] = useState<ProviderServiceSaveError | null>(null);
  const [opened] = useState<EditNameValues>(() => ({
    name: service.name,
    parentId: service.parentServiceId,
    categories: service.categories,
  }));

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EditNameValues>({
    resolver: zodResolver(editNameSchema),
    defaultValues: opened,
  });
  const values = useWatch({ control }) as EditNameValues;
  const changed = Object.keys(nameChanges(opened, values)).length > 0;
  const [problem] = nameProblems(
    [values.name],
    takenNames(services, NAME_TYPE_CODE[type], service.id),
  );
  const nameError = problem
    ? t(`serviceNames.errors.${problem}`)
    : errors.name?.message
      ? t(errors.name.message)
      : null;
  const TypeIcon = NAME_TYPE_ICON[type];

  const submit = handleSubmit(async (draft) => {
    const changes = nameChanges(opened, draft);
    if (problem || !changed || update.isPending) return;
    setError(null);
    try {
      await update.mutateAsync({ id: service.id, changes, categories: draft.categories });
      if (changes.parentServiceId !== undefined) onMoved(service.id, changes.parentServiceId);
      toast.success(t("serviceNames.form.saved", { name: changes.name ?? service.name }));
      onClose();
    } catch (failure) {
      setError(resolveNameError(failure));
    }
  });

  return (
    <NameDialogShell
      title={t("serviceNames.form.editTitle")}
      description={t("serviceNames.form.editHint")}
      submitLabel={t("serviceNames.form.save")}
      canSubmit={changed && !problem}
      saving={update.isPending}
      dirty={changed}
      pickerOpen={pickerOpen}
      onPickerClose={() => setPickerOpen(false)}
      onSubmit={submit}
      onClose={onClose}
    >
      {error && <ProviderServiceSaveErrorBanner error={error} />}

      <div>
        <FieldLabel>{t("serviceNames.form.type")}</FieldLabel>
        <p className="flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-app-bg)] px-4 py-2 text-sm">
          <TypeIcon aria-hidden className="size-4.5 shrink-0" />
          <span className="font-bold">{t(`serviceNames.types.${type}`)}</span>
          <span className="text-xs text-[var(--color-muted)]">
            {t("serviceNames.form.typeFixed")}
          </span>
        </p>
      </div>

      <div>
        <FieldLabel id={`${ids}-parent`} hint={t("serviceNames.form.parentHint")}>
          {t("serviceNames.form.parent")}
        </FieldLabel>
        <Controller
          control={control}
          name="parentId"
          render={({ field }) => (
            <ParentPicker
              tree={tree}
              value={field.value}
              onChange={field.onChange}
              exclude={node}
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              disabled={update.isPending}
              labelledBy={`${ids}-parent`}
            />
          )}
        />
      </div>

      <div>
        <FieldLabel htmlFor={`${ids}-name`} required>
          {t("serviceNames.form.name")}
        </FieldLabel>
        <Input
          id={`${ids}-name`}
          autoComplete="off"
          autoFocus={!moving}
          disabled={update.isPending}
          invalid={nameError !== null}
          aria-describedby={nameError ? `${ids}-name-error` : undefined}
          {...register("name")}
        />
        {nameError && (
          <p
            id={`${ids}-name-error`}
            role="alert"
            className="mt-1 text-xs text-[var(--color-danger-600)]"
          >
            {nameError}
          </p>
        )}
      </div>

      <div>
        <FieldLabel hint={t("serviceNames.form.optional")}>
          {t("serviceNames.form.category")}
        </FieldLabel>
        <Controller
          control={control}
          name="categories"
          render={({ field }) => (
            <ProductCategoriesField
              value={field.value}
              onChange={field.onChange}
              disabled={update.isPending}
            />
          )}
        />
      </div>

      {changed && (details.data?.users.length ?? 0) > 0 && (
        <p className="flex items-center gap-2.5 rounded-[var(--radius-sm)] bg-[var(--color-navy-50)] px-4 py-3 text-xs text-[var(--color-brand-blue)]">
          <BellRing aria-hidden className="size-4 shrink-0" />
          {t("serviceNames.form.notify")}
        </p>
      )}
    </NameDialogShell>
  );
}
