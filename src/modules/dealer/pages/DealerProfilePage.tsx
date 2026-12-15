/**
 * @file DealerProfilePage.tsx
 *
 * Dealer "الملف الشخصي" (`/provider/dealer/profile`). Shows what the dealer
 * entered at registration, grouped the way the signup wizard groups it:
 *
 * - Side column: identity (photo, store and owner name, login/contact data,
 *   security actions) and the read-only Miqwad rate.
 * - Main column: business & VAT, national address, payout bank account —
 *   from `GET /api/profile/dealer`.
 *
 * Personal data comes from `GET /api/profile` (shared with the rate hook).
 * Left out on purpose: raw coordinates, internal ids, and the legacy
 * free-text `address` / `city` user fields (replaced by the national
 * address). Business, address and bank data are read-only here.
 */

import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Building2,
  Landmark,
  MapPin,
  Pencil,
  RotateCw,
  ShieldCheck,
  User,
  ExternalLink,
  FileWarning,
} from "lucide-react";
import {
  ProviderCard,
  ProviderEmptyState,
  ProviderPageHeader,
  ProviderSkeleton,
  ProviderStatusPill,
} from "@shared/provider-ui";
import { useAccountProfileQuery } from "@modules/profile/hooks/useProfileQueries";
import { ProfileImageUpload } from "@modules/profile/components/ProfileImageUpload";
import { AccountSecurityActions } from "@modules/profile/components/AccountSecurityActions";
import {
  formatIbanForDisplay,
  sanitizeLocalMobile,
} from "@modules/auth/register/dealer/dealerRegisterFormat";
import type { AccountProfile } from "@modules/profile/types";
import { DealerCommercialRateCard } from "../components/DealerCommercialRateCard";
import { ProfileField, ProfileSection } from "../components/profile/ProfileSection";
import { DealerAccountEditDialog } from "../components/profile/DealerAccountEditDialog";
import { useDealerBusinessProfile } from "../hooks/useDealerBusinessProfile";
import type { DealerBusinessProfile } from "../types";

const SIGNUP = "auth.dealerSignup";

/** "+966 5XXXXXXXX" for any stored form (5…, 05…, 9665…, 009665…). */
function formatSaudiPhone(raw: string | null): string | null {
  if (!raw) return null;
  const local = sanitizeLocalMobile(raw);
  return local.length === 9 ? `+966 ${local}` : raw;
}

function mapUrl(business: DealerBusinessProfile): string | null {
  if (business.latitude === null || business.longitude === null) return null;
  return `https://www.google.com/maps?q=${business.latitude},${business.longitude}`;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function DealerProfilePage() {
  const { t } = useTranslation();
  const profileQuery = useAccountProfileQuery();
  const businessQuery = useDealerBusinessProfile();
  const [editOpen, setEditOpen] = useState(false);

  if (profileQuery.isLoading) {
    return (
      <div className="provider-fade-up space-y-5" aria-busy>
        <ProviderSkeleton variant="block" height={48} />
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5">
            <ProviderSkeleton variant="block" height={360} />
            <ProviderSkeleton variant="block" height={120} />
          </div>
          <div className="space-y-5 lg:col-span-2">
            <ProviderSkeleton variant="block" height={150} />
            <ProviderSkeleton variant="block" height={180} />
            <ProviderSkeleton variant="block" height={150} />
          </div>
        </div>
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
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

  const profile = profileQuery.data;
  const business = businessQuery.data ?? null;

  return (
    <div className="provider-fade-up space-y-5">
      <ProviderPageHeader
        icon={<User className="h-5 w-5" aria-hidden />}
        title={t("accountProfile.title")}
        subtitle={t("dealer.profile.subtitle")}
      />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        {/* ── Side: identity + rate ─────────────────────────────────────── */}
        <div className="space-y-5">
          <IdentityCard
            profile={profile}
            companyName={business?.companyName ?? null}
            onEdit={() => setEditOpen(true)}
          />
          <DealerCommercialRateCard />
        </div>

        {/* ── Main: business data from the registration wizard ─────────── */}
        <div className="space-y-5 lg:col-span-2">
          <BusinessColumn
            isLoading={businessQuery.isLoading}
            isError={businessQuery.isError}
            isFetching={businessQuery.isFetching}
            onRetry={() => void businessQuery.refetch()}
            business={business}
          />
        </div>
      </div>

      {editOpen && <DealerAccountEditDialog profile={profile} onClose={() => setEditOpen(false)} />}
    </div>
  );
}

// ── Identity (side) ───────────────────────────────────────────────────────────

function IdentityCard({
  profile,
  companyName,
  onEdit,
}: {
  profile: AccountProfile;
  companyName: string | null;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const displayName = companyName ?? profile.fullName ?? "—";
  const initial = displayName.trim().charAt(0) || "م";

  return (
    <ProviderCard as="section" className="p-5" aria-labelledby="dealer-identity-name">
      <div className="flex items-center gap-4">
        <ProfileImageUpload fallbackInitial={initial} />
        <div className="min-w-0 flex-1">
          <h2
            id="dealer-identity-name"
            className="truncate text-lg font-[var(--font-display)] font-bold text-[var(--color-ink-body)]"
          >
            {displayName}
          </h2>
          {companyName && profile.fullName && (
            <p className="truncate text-sm text-[var(--color-muted)]">{profile.fullName}</p>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-[var(--color-divider)] pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
            {t(`${SIGNUP}.steps.account`)}
          </h3>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-1 text-xs font-medium text-[var(--color-brand-orange)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-brand-50)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/40 focus-visible:outline-none"
            aria-label={t("dealer.profile.editAccountTitle")}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {t("dealer.profile.edit")}
          </button>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <ProfileField label={t("accountProfile.fullName")} value={profile.fullName} />
          <ProfileField label={t("accountProfile.email")} value={profile.email} ltr />
          <ProfileField
            label={t("accountProfile.phoneNumber")}
            value={formatSaudiPhone(profile.phoneNumber)}
            ltr
          />
          <ProfileField
            label={t("accountProfile.identityNumber")}
            value={profile.identityNumber}
            ltr
            emptyLabel={t("dealer.profile.notAdded")}
          />
        </dl>
      </div>

      <div className="mt-5 border-t border-[var(--color-divider)] pt-4">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink-body)]">
          <ShieldCheck className="h-4 w-4 text-[var(--color-muted)]" aria-hidden />
          {t("accountProfile.securitySection")}
        </h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <AccountSecurityActions
            currentPhone={profile.phoneNumber}
            buttonClassName="w-full justify-center px-3 whitespace-nowrap"
          />
        </div>
      </div>
    </ProviderCard>
  );
}

// ── Business column (main) ────────────────────────────────────────────────────

function BusinessColumn({
  isLoading,
  isError,
  isFetching,
  onRetry,
  business,
}: {
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  business: DealerBusinessProfile | null;
}) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <>
        <ProviderSkeleton variant="block" height={150} />
        <ProviderSkeleton variant="block" height={180} />
        <ProviderSkeleton variant="block" height={150} />
      </>
    );
  }

  if (isError) {
    return (
      <ProviderCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3" role="status">
          <p className="text-sm text-[var(--color-muted)]">{t("dealer.profile.loadFailed")}</p>
          <button
            type="button"
            onClick={onRetry}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-brand-orange)] hover:underline disabled:opacity-60"
          >
            <RotateCw className={isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
            {t("common.retry")}
          </button>
        </div>
      </ProviderCard>
    );
  }

  if (!business) {
    return (
      <ProviderCard className="p-5">
        <ProviderEmptyState
          icon={<FileWarning className="h-6 w-6" aria-hidden />}
          title={t("dealer.profile.missingTitle")}
          description={t("dealer.profile.missingHint")}
        />
      </ProviderCard>
    );
  }

  return (
    <>
      <BusinessSection business={business} />
      <AddressSection business={business} />
      <BankSection business={business} />
    </>
  );
}

function FieldGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <dl
      className={
        cols === 3
          ? "grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3"
          : "grid gap-x-6 gap-y-4 sm:grid-cols-2"
      }
    >
      {children}
    </dl>
  );
}

function BusinessSection({ business }: { business: DealerBusinessProfile }) {
  const { t } = useTranslation();
  const status = business.taxRegistrationStatus;

  return (
    <ProfileSection
      icon={<Building2 className="h-4 w-4" />}
      title={t(`${SIGNUP}.steps.business`)}
      aside={
        status === null ? undefined : (
          <ProviderStatusPill
            label={t(
              status === 1 ? "dealer.profile.taxRegistered" : "dealer.profile.taxNotRegistered",
            )}
            tone={status === 1 ? "success" : "neutral"}
          />
        )
      }
    >
      <FieldGrid>
        <ProfileField label={t(`${SIGNUP}.business.companyName`)} value={business.companyName} />
        <ProfileField
          label={t(`${SIGNUP}.business.commercialRegister`)}
          value={business.commercialRegister}
          ltr
          copyable
        />
        {status === 1 && (
          <ProfileField
            label={t(`${SIGNUP}.business.vatNumber`)}
            value={business.vatNumber}
            ltr
            copyable
          />
        )}
      </FieldGrid>
    </ProfileSection>
  );
}

function AddressSection({ business }: { business: DealerBusinessProfile }) {
  const { t } = useTranslation();
  const url = mapUrl(business);

  return (
    <ProfileSection
      icon={<MapPin className="h-4 w-4" />}
      title={t(`${SIGNUP}.steps.address`)}
      aside={
        url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-xs)] px-2 py-1 text-xs font-medium text-[var(--color-brand-orange)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-brand-50)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/40 focus-visible:outline-none"
          >
            {t("dealer.profile.openMap")}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : undefined
      }
    >
      <FieldGrid cols={3}>
        <ProfileField label={t(`${SIGNUP}.address.city`)} value={business.city} />
        <ProfileField label={t(`${SIGNUP}.address.district`)} value={business.district} />
        <ProfileField label={t(`${SIGNUP}.address.street`)} value={business.street} />
        <ProfileField
          label={t(`${SIGNUP}.address.buildingNumber`)}
          value={business.buildingNumber}
          ltr
        />
        <ProfileField label={t(`${SIGNUP}.address.postalCode`)} value={business.postalCode} ltr />
        <ProfileField
          label={t(`${SIGNUP}.address.additionalNumber`)}
          value={business.additionalNumber}
          ltr
        />
        {business.shortNumber && (
          <ProfileField
            label={t("dealer.profile.shortNumber")}
            value={business.shortNumber}
            ltr
            copyable
          />
        )}
      </FieldGrid>
    </ProfileSection>
  );
}

function BankSection({ business }: { business: DealerBusinessProfile }) {
  const { t } = useTranslation();

  return (
    <ProfileSection icon={<Landmark className="h-4 w-4" />} title={t(`${SIGNUP}.steps.bank`)}>
      <FieldGrid>
        <ProfileField label={t(`${SIGNUP}.bank.bankName`)} value={business.bankName} />
        <ProfileField
          label={t(`${SIGNUP}.bank.holderName`)}
          value={business.bankAccountHolderName}
        />
        <ProfileField
          className="sm:col-span-2"
          label={t(`${SIGNUP}.bank.iban`)}
          value={business.iban ? formatIbanForDisplay(business.iban) : null}
          ltr
          copyable
        />
      </FieldGrid>
      <p className="mt-4 border-t border-[var(--color-divider)] pt-3 text-xs text-[var(--color-muted)]">
        {t("dealer.profile.bankHint")}
      </p>
    </ProfileSection>
  );
}
