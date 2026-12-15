/**
 * @file ProviderAccountPage.tsx
 *
 * Provider's own account/security page (dealer, workshop, scrap alike),
 * backed by the shared, role-neutral /api/profile surface in
 * `@modules/profile/*` (api/hooks/schemas/types). Built entirely from the
 * provider design system (`@shared/provider-ui`) — visually distinct from
 * `AdminProfilePage`, which this page does not import from or share UI with.
 *
 * Two-mode page: VIEW (grouped display cards) and EDIT (inline RHF+Zod form).
 * Password reset and the two-step phone-change OTP flow live in
 * `AccountSecurityActions` (shared with the dealer profile).
 *
 * GET /api/profile response shape is unverified in swagger — profileApi's
 * adaptProfile degrades every field to null, rendered here as "—".
 *
 * Rendered inside each provider dashboard's own layout (dealer / workshop /
 * scrap `…/account`). A dashboard can add its own read-only sections below
 * the identity banner via `extraSections`.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  User,
  Pencil,
  X,
  Save,
  Loader2,
  Phone,
  Mail,
  MapPin,
  IdCard,
} from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import {
  ProviderCard,
  ProviderPageHeader,
  ProviderSkeleton,
  ProviderInput,
  ProviderStatusPill,
} from "@shared/provider-ui";
import {
  accountProfileEditSchema,
  type AccountProfileEditFormValues,
} from "@modules/profile/schemas/accountProfile.schemas";
import {
  useAccountProfileQuery,
  useUpdateAccountProfileMutation,
} from "@modules/profile/hooks/useProfileQueries";
import type { AccountProfile } from "@modules/profile/types";
import { ProfileImageUpload } from "@modules/profile/components/ProfileImageUpload";
import { ProviderAddressesSection } from "@modules/profile/components/ProviderAddressesSection";
import {
  AccountSecurityActions,
  accountBtnPrimary,
  accountBtnSecondary,
} from "@modules/profile/components/AccountSecurityActions";

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildDefaults(profile: AccountProfile | undefined): AccountProfileEditFormValues {
  return {
    fullName: profile?.fullName ?? "",
    phoneNumber: profile?.phoneNumber ?? "",
    address: profile?.address ?? "",
    city: profile?.city ?? "",
    identityNumber: profile?.identityNumber ?? "",
  };
}

interface DisplayFieldProps {
  icon: React.ReactNode;
  label: string;
  value: string | null | undefined;
}

function DisplayField({ icon, label, value }: DisplayFieldProps) {
  return (
    <div className="flex items-start gap-3 rounded-[var(--radius-lg)] p-3 transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)]">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-50)]">
        <span className="text-[var(--color-brand-orange)]">{icon}</span>
      </div>
      <div className="min-w-0">
        <p className="text-xs text-[var(--color-muted)]">{label}</p>
        <p className="text-sm font-medium text-[var(--color-ink-body)]">{value || "—"}</p>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

interface ProviderAccountPageProps {
  /** Dashboard-specific read-only sections, shown under the identity banner. */
  extraSections?: ReactNode;
}

export function ProviderAccountPage({ extraSections }: ProviderAccountPageProps = {}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const initializedRef = useRef(false);

  const profileQuery = useAccountProfileQuery();
  const updateMutation = useUpdateAccountProfileMutation();
  const profile = profileQuery.data;

  const form = useForm<AccountProfileEditFormValues>({
    resolver: zodResolver(accountProfileEditSchema),
    defaultValues: buildDefaults(undefined),
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = form;

  useEffect(() => {
    if (profile && !initializedRef.current) {
      reset(buildDefaults(profile));
      initializedRef.current = true;
    }
  }, [profile, reset]);

  const handleEdit = () => {
    reset(buildDefaults(profile));
    setIsEditing(true);
  };

  const handleCancel = () => {
    reset(buildDefaults(profile));
    setIsEditing(false);
  };

  const onSubmit = (data: AccountProfileEditFormValues) => {
    updateMutation.mutate(data, {
      onSuccess: () => {
        toast.success(t("accountProfile.saveSuccess"));
        setIsEditing(false);
      },
      onError: () => {
        toast.error(t("accountProfile.saveFailed"));
      },
    });
  };

  // ── Loading ──────────────────────────────────────────────────────────────────

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-6 provider-fade-up">
        <ProviderSkeleton variant="block" height={48} />
        <ProviderSkeleton variant="block" height={180} />
        <ProviderSkeleton variant="block" height={180} />
        <ProviderSkeleton variant="block" height={130} />
      </div>
    );
  }

  // ── Error ────────────────────────────────────────────────────────────────────

  if (profileQuery.isError || !profile) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-[var(--color-muted)]">{t("common.errorTitle")}</p>
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="text-sm font-medium text-[var(--color-brand-orange)] hover:underline"
        >
          {t("common.errorRetry")}
        </button>
      </div>
    );
  }

  const initial = profile.fullName?.trim().charAt(0) || "م";

  const btnPrimary = accountBtnPrimary;
  const btnSecondary = accountBtnSecondary;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="space-y-6 provider-fade-up">
        {/* ── Header ──────────────────────────────────────────────────────── */}
        <ProviderPageHeader
          icon={<User className="h-5 w-5" aria-hidden />}
          title={t("accountProfile.title")}
          subtitle={t("accountProfile.subtitle")}
          actions={
            isEditing ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleCancel} className={btnSecondary}>
                  <X className="h-4 w-4" aria-hidden />
                  {t("common.cancel")}
                </button>
                <button type="submit" disabled={updateMutation.isPending} className={btnPrimary}>
                  {updateMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden />
                  )}
                  {t("common.save")}
                </button>
              </div>
            ) : (
              <button type="button" onClick={handleEdit} className={btnPrimary}>
                <Pencil className="h-4 w-4" aria-hidden />
                {t("accountProfile.editBtn")}
              </button>
            )
          }
        />

        {/* ── Identity banner ─────────────────────────────────────────────── */}
        <ProviderCard interactive style={{ animationDelay: "40ms" }}>
          <div className="flex flex-wrap items-center gap-4">
            <ProfileImageUpload fallbackInitial={initial} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-[var(--font-display)] text-xl font-bold text-[var(--color-ink-body)]">
                {profile.fullName || "—"}
              </h2>
              <p className="text-sm text-[var(--color-muted)]">
                {profile.email || t("accountProfile.subtitle")}
              </p>
            </div>
            <ProviderStatusPill label={t("accountProfile.securitySection")} tone="brand" />
          </div>
        </ProviderCard>

        {extraSections}

        {/* ── Personal Info ───────────────────────────────────────────────── */}
        <ProviderCard interactive style={{ animationDelay: "70ms" }}>
          <h2 className="mb-4 text-sm font-semibold text-[var(--color-ink-body)]">
            {t("accountProfile.personalSection")}
          </h2>

          {isEditing ? (
            <div className="space-y-4">
              <ProviderInput
                id="fullName"
                label={t("accountProfile.fullName")}
                error={errors.fullName?.message ? t(errors.fullName.message) : undefined}
                {...register("fullName")}
              />
              <ProviderInput
                id="identityNumber"
                label={t("accountProfile.identityNumber")}
                error={errors.identityNumber?.message ? t(errors.identityNumber.message) : undefined}
                {...register("identityNumber")}
              />
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <DisplayField
                icon={<User className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.fullName")}
                value={profile.fullName}
              />
              <DisplayField
                icon={<IdCard className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.identityNumber")}
                value={profile.identityNumber}
              />
            </div>
          )}
        </ProviderCard>

        {/* ── Contact ──────────────────────────────────────────────────────── */}
        <ProviderCard interactive style={{ animationDelay: "100ms" }}>
          <h2 className="mb-4 text-sm font-semibold text-[var(--color-ink-body)]">
            {t("accountProfile.contactSection")}
          </h2>

          {isEditing ? (
            <div className="space-y-4">
              <ProviderInput
                id="phoneNumber"
                type="tel"
                label={t("accountProfile.phoneNumber")}
                leadingIcon={<Phone className="h-4 w-4" aria-hidden />}
                error={errors.phoneNumber?.message ? t(errors.phoneNumber.message) : undefined}
                {...register("phoneNumber")}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <ProviderInput
                  id="address"
                  label={t("accountProfile.address")}
                  error={errors.address?.message ? t(errors.address.message) : undefined}
                  {...register("address")}
                />
                <ProviderInput
                  id="city"
                  label={t("accountProfile.city")}
                  error={errors.city?.message ? t(errors.city.message) : undefined}
                  {...register("city")}
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <DisplayField
                icon={<Phone className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.phoneNumber")}
                value={profile.phoneNumber}
              />
              <DisplayField
                icon={<Mail className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.email")}
                value={profile.email}
              />
              <DisplayField
                icon={<MapPin className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.address")}
                value={profile.address}
              />
              <DisplayField
                icon={<MapPin className="h-4 w-4" aria-hidden />}
                label={t("accountProfile.city")}
                value={profile.city}
              />
            </div>
          )}
        </ProviderCard>

        {/* ── Addresses ────────────────────────────────────────────────────── */}
        <ProviderAddressesSection style={{ animationDelay: "115ms" }} />

        {/* ── Security ─────────────────────────────────────────────────────── */}
        <ProviderCard interactive style={{ animationDelay: "130ms" }}>
          <h2 className="mb-4 text-sm font-semibold text-[var(--color-ink-body)]">
            {t("accountProfile.securitySection")}
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <AccountSecurityActions currentPhone={profile.phoneNumber} />
          </div>
        </ProviderCard>
      </div>

    </form>
  );
}
