/**
 * @file DealerAccountEditDialog.tsx
 *
 * Edits the dealer's own name and (optional) identity number through
 * `PUT /api/profile`. Phone has its own OTP flow, and the backend offers no
 * way to change the e-mail; the form says both. Fields left out of the body
 * keep their value, so the legacy `address` / `city` are not sent.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { useUpdateAccountProfileMutation } from "@modules/profile/hooks/useProfileQueries";
import { accountBtnPrimary, accountBtnSecondary } from "@modules/profile/components/accountButtons";
import type { AccountProfile } from "@modules/profile/types";
import { resolveBusinessSaveError } from "../../lib/businessProfileEdit";

/** Backend keyword that empties an optional profile field (docs, profile §2). */
const CLEAR_FIELD = "clear";

// Same limits as the dealer signup (fullName ≤100, identityNumber optional ≤20).
const dealerAccountEditSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { message: "accountProfile.errors.required" })
    .max(100, { message: "auth.dealerSignup.errors.tooLong" }),
  identityNumber: z.string().trim().max(20, { message: "auth.dealerSignup.errors.tooLong" }),
});

type DealerAccountEditValues = z.infer<typeof dealerAccountEditSchema>;

interface DealerAccountEditDialogProps {
  profile: AccountProfile;
  onClose: () => void;
}

export function DealerAccountEditDialog({ profile, onClose }: DealerAccountEditDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const mutation = useUpdateAccountProfileMutation();
  const [saveError, setSaveError] = useState<ProviderServiceSaveError | null>(null);

  const form = useForm<DealerAccountEditValues>({
    resolver: zodResolver(dealerAccountEditSchema),
    defaultValues: {
      fullName: profile.fullName ?? "",
      identityNumber: profile.identityNumber ?? "",
    },
  });
  const { errors } = form.formState;

  const onSubmit = (values: DealerAccountEditValues) => {
    const identityNumber = values.identityNumber.trim();
    setSaveError(null);
    mutation.mutate(
      {
        fullName: values.fullName.trim(),
        ...(identityNumber
          ? { identityNumber }
          : profile.identityNumber && { identityNumber: CLEAR_FIELD }),
      },
      {
        onSuccess: () => {
          toast.success(t("accountProfile.saveSuccess"));
          onClose();
        },
        onError: (error) => setSaveError(resolveBusinessSaveError(error).banner),
      },
    );
  };

  return (
    <ProviderDialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
      title={t("dealer.profile.editAccountTitle")}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className={accountBtnSecondary}
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={form.handleSubmit(onSubmit)}
            disabled={mutation.isPending}
            className={accountBtnPrimary}
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Save className="h-4 w-4" aria-hidden />
            )}
            {t("common.save")}
          </button>
        </>
      }
    >
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
        {saveError && <ProviderServiceSaveErrorBanner error={saveError} />}
        <ProviderInput
          id="dealer-fullName"
          label={t("accountProfile.fullName")}
          autoComplete="name"
          error={errors.fullName?.message ? t(errors.fullName.message) : undefined}
          {...form.register("fullName")}
        />
        <ProviderInput
          id="dealer-identityNumber"
          inputMode="numeric"
          label={`${t("accountProfile.identityNumber")} (${t("auth.dealerSignup.optional")})`}
          error={errors.identityNumber?.message ? t(errors.identityNumber.message) : undefined}
          {...form.register("identityNumber")}
        />
        <p className="text-xs text-[var(--color-muted)]">{t("dealer.profile.accountEditHint")}</p>
      </form>
    </ProviderDialog>
  );
}
