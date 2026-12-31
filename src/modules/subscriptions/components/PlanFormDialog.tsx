/**
 * @file PlanFormDialog.tsx
 * @description Create + edit dialog for a subscription plan (one dialog, two
 * modes) — Radix Dialog + react-hook-form + the Stage-1 zod schema
 * (`subscriptionPlanSchema`). Exactly four fields: name, description, price,
 * durationInDays. On submit it calls `useCreatePlan` / `useUpdatePlan` (which
 * own query invalidation), toasts success, and closes. On failure it stays open
 * and shows the backend's own (localised) reason, e.g. a plan name in use.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { financeServerMessages } from "@modules/dealer-finance/lib/financeErrors";
import { useToast } from "@shared/components/ui/toastContext";
import {
  subscriptionPlanSchema,
  type SubscriptionPlanFormValues,
} from "../schemas/subscriptionPlan.schema";
import { useCreatePlan, useUpdatePlan } from "../hooks/useSubscriptionQueries";
import type { SubscriptionPlan, SubscriptionPlanWritePayload } from "../types";

interface PlanFormDialogProps {
  plan: SubscriptionPlan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Month, quarter, half year, year — the lengths of the live plans. */
const DURATION_PRESETS = [30, 90, 180, 365] as const;

export function PlanFormDialog({ plan, open, onOpenChange }: PlanFormDialogProps) {
  const { t, i18n } = useTranslation();
  const toast = useToast();

  const createMutation = useCreatePlan();
  const updateMutation = useUpdatePlan();

  const isEdit = !!plan;
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm<
    z.input<typeof subscriptionPlanSchema>,
    unknown,
    SubscriptionPlanFormValues
  >({
    resolver: zodResolver(subscriptionPlanSchema),
    defaultValues: {
      name: "",
      description: "",
      price: undefined,
      durationInDays: undefined,
    },
  });
  const [saveError, setSaveError] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) return;
    if (plan) {
      form.reset({
        name: plan.name,
        description: plan.description ?? "",
        price: plan.price,
        durationInDays: plan.durationInDays,
      });
    } else {
      form.reset({
        name: "",
        description: "",
        price: undefined,
        durationInDays: undefined,
      });
    }
  }, [open, plan, form]);

  const onSubmit = async (values: SubscriptionPlanFormValues) => {
    setSaveError(null);
    const description = values.description?.trim();
    const payload: SubscriptionPlanWritePayload = {
      name: values.name.trim(),
      description: description ? description : undefined,
      price: values.price,
      durationInDays: values.durationInDays,
    };

    try {
      if (isEdit && plan) {
        await updateMutation.mutateAsync({ id: plan.id, payload });
        toast.success(t("superAdmin.plans.toasts.updated"));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t("superAdmin.plans.toasts.created"));
      }
      onOpenChange(false);
    } catch (error) {
      const reasons = financeServerMessages(error);
      setSaveError(reasons.length > 0 ? reasons : [t("common.saveFailed")]);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={(val) => !isPending && onOpenChange(val)}>
      <DialogContent className="sm:max-w-[480px]" dir={i18n.dir()}>
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle>
            {isEdit
              ? t("superAdmin.plans.form.editTitle")
              : t("superAdmin.plans.form.createTitle")}
          </DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form
            id="plan-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("superAdmin.plans.form.nameLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={t("superAdmin.plans.form.namePlaceholder")}
                    />
                  </FormControl>
                  <FormMessage>
                    {fieldState.error?.message && t(fieldState.error.message)}
                  </FormMessage>
                </FormItem>
              )}
            />

            <Controller
              control={form.control}
              name="description"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("superAdmin.plans.form.descriptionLabel")}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      value={field.value ?? ""}
                      rows={3}
                      placeholder={t("superAdmin.plans.form.descriptionPlaceholder")}
                    />
                  </FormControl>
                  <FormMessage>
                    {fieldState.error?.message && t(fieldState.error.message)}
                  </FormMessage>
                </FormItem>
              )}
            />

            <Controller
              control={form.control}
              name="price"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("superAdmin.plans.form.priceLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      dir="ltr"
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(e.target.value === "" ? undefined : Number(e.target.value))
                      }
                      placeholder={t("superAdmin.plans.form.pricePlaceholder")}
                    />
                  </FormControl>
                  <FormMessage>
                    {fieldState.error?.message && t(fieldState.error.message)}
                  </FormMessage>
                </FormItem>
              )}
            />

            <Controller
              control={form.control}
              name="durationInDays"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("superAdmin.plans.form.durationLabel")}</FormLabel>
                  <div className="flex flex-wrap gap-2">
                    {DURATION_PRESETS.map((days) => (
                      <Button
                        key={days}
                        type="button"
                        size="sm"
                        variant={field.value === days ? "secondary" : "outline"}
                        aria-pressed={field.value === days}
                        onClick={() => field.onChange(days)}
                      >
                        {t(`superAdmin.plans.durationPresets.${days}`)}
                      </Button>
                    ))}
                  </div>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(e.target.value === "" ? undefined : Number(e.target.value))
                      }
                      placeholder={t("superAdmin.plans.form.durationPlaceholder")}
                    />
                  </FormControl>
                  <FormMessage>
                    {fieldState.error?.message && t(fieldState.error.message)}
                  </FormMessage>
                </FormItem>
              )}
            />

            {saveError && (
              <div
                role="alert"
                className="rounded-[var(--radius-md)] border border-[var(--color-danger-500)] p-3 text-sm text-[var(--color-danger-500)]"
              >
                {saveError.map((message) => (
                  <p key={message}>{message}</p>
                ))}
              </div>
            )}
          </form>
        </Form>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-[var(--color-divider)] pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {t("common.cancel")}
          </Button>
          <Button form="plan-form" type="submit" disabled={isPending}>
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {isPending ? t("superAdmin.plans.form.saving") : t("common.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
