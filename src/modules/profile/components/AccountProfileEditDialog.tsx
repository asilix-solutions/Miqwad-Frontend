/**
 * @file AccountProfileEditDialog.tsx
 *
 * Edits the signed-in provider's own account details through
 * `PUT /api/profile`: full name (required), identity number, city and
 * address (all optional per `UpdateProfileRequestDto`). The phone is not in
 * that DTO and changes through the OTP flow, and the e-mail is not editable,
 * so neither appears here.
 *
 * Validation only judges what the user changes: values already stored on the
 * backend are never flagged on open, and Save stays disabled until something
 * actually changed.
 */

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import { useUpdateAccountProfileMutation } from "../hooks/useProfileQueries";
import {
  createAccountProfileEditSchema,
  sanitizeIdentityInput,
  type AccountProfileEditFormValues,
} from "../schemas/accountProfile.schemas";
import type { AccountProfile } from "../types";
import { accountBtnPrimary, accountBtnSecondary } from "./AccountSecurityActions";

function toFormValues(profile: AccountProfile): AccountProfileEditFormValues {
  return {
    fullName: profile.fullName ?? "",
    identityNumber: profile.identityNumber ?? "",
    city: profile.city ?? "",
    address: profile.address ?? "",
  };
}

interface AccountProfileEditDialogProps {
  profile: AccountProfile;
  onClose: () => void;
}

export function AccountProfileEditDialog({ profile, onClose }: AccountProfileEditDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const mutation = useUpdateAccountProfileMutation();

  const initial = useMemo(() => toFormValues(profile), [profile]);
  const schema = useMemo(() => createAccountProfileEditSchema(initial), [initial]);

  const form = useForm<AccountProfileEditFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });
  const { errors, isDirty } = form.formState;
  const optional = (label: string) => `${label} (${t("common.optional")})`;
  const fieldError = (message: string | undefined) => (message ? t(message) : undefined);

  const onSubmit = (values: AccountProfileEditFormValues) => {
    mutation.mutate(
      {
        fullName: values.fullName.trim(),
        identityNumber: values.identityNumber.trim(),
        city: values.city.trim(),
        address: values.address.trim(),
      },
      {
        onSuccess: () => {
          toast.success(t("accountProfile.saveSuccess"));
          onClose();
        },
        onError: () => {
          toast.error(t("accountProfile.saveFailed"));
        },
      },
    );
  };

  const identityField = form.register("identityNumber");

  return (
    <ProviderDialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
      title={t("accountProfile.editDialogTitle")}
      description={t("accountProfile.editDialogDescription")}
      size="md"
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
            type="submit"
            form="account-profile-edit-form"
            disabled={mutation.isPending || !isDirty}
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
      <form
        id="account-profile-edit-form"
        onSubmit={form.handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        <ProviderInput
          id="accountFullName"
          label={t("accountProfile.fullName")}
          required
          autoComplete="name"
          maxLength={100}
          error={fieldError(errors.fullName?.message)}
          {...form.register("fullName")}
        />
        <ProviderInput
          id="accountIdentityNumber"
          label={optional(t("accountProfile.identityNumber"))}
          hint={t("accountProfile.identityHint")}
          inputMode="numeric"
          dir="ltr"
          maxLength={20}
          error={fieldError(errors.identityNumber?.message)}
          {...identityField}
          onChange={(e) => {
            // Only reshape what the user types; a stored value is left untouched.
            e.target.value = sanitizeIdentityInput(e.target.value);
            void identityField.onChange(e);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <ProviderInput
            id="accountCity"
            label={optional(t("accountProfile.city"))}
            autoComplete="address-level2"
            maxLength={100}
            error={fieldError(errors.city?.message)}
            {...form.register("city")}
          />
          <ProviderInput
            id="accountAddress"
            label={optional(t("accountProfile.address"))}
            autoComplete="street-address"
            maxLength={250}
            error={fieldError(errors.address?.message)}
            {...form.register("address")}
          />
        </div>
      </form>
    </ProviderDialog>
  );
}
