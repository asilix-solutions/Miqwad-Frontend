/**
 * @file ProviderAccountPage.tsx
 *
 * Provider's own profile page (workshop `/provider/workshop/account`, scrap
 * `/provider/scrap/account`), backed by the role-neutral /api/profile surface
 * in `@modules/profile/*`. Built from the provider design system
 * (`@shared/provider-ui`), visually distinct from `AdminProfilePage`.
 *
 * Layout, by what the provider manages most:
 *   1. Identity banner — photo, name, e-mail, phone, rating (when sent).
 *   2. Locations — the provider's addresses as map cards (main column).
 *   3. Side column — account details (edited in a dialog), working hours
 *      (workshop only), and security (password / phone OTP).
 *
 * There is no page-wide edit mode: each section edits only its own data, so
 * a field the user did not touch can never block a save.
 */

import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { User, Pencil, Phone, Mail, Star, ShieldCheck, IdCard } from "lucide-react";
import { ProviderCard, ProviderPageHeader, ProviderSkeleton } from "@shared/provider-ui";
import { useAccountProfileQuery } from "@modules/profile/hooks/useProfileQueries";
import { ProfileImageUpload } from "@modules/profile/components/ProfileImageUpload";
import { ProviderAddressesSection } from "@modules/profile/components/ProviderAddressesSection";
import { AccountSecurityActions } from "@modules/profile/components/AccountSecurityActions";
import { AccountProfileEditDialog } from "@modules/profile/components/AccountProfileEditDialog";
import { ChangePhoneDialog } from "@modules/profile/components/ChangePhoneDialog";
import { WorkingHoursCard } from "@modules/profile/components/WorkingHoursCard";
import { SectionHeading } from "@modules/profile/components/SectionHeading";
import { formatSaudiMobile } from "@modules/profile/lib/saudiPhone";

// ── Building blocks ───────────────────────────────────────────────────────────

interface DetailRowProps {
  label: string;
  value: string | null | undefined;
  /** Digits / e-mail: isolated left-to-right inside Arabic text. */
  ltr?: boolean;
  emptyLabel: string;
}

function DetailRow({ label, value, ltr, emptyLabel }: DetailRowProps) {
  const hasValue = !!value && value.trim() !== "";
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-xs text-[var(--color-muted)]">{label}</dt>
      <dd
        className={
          hasValue
            ? "min-w-0 text-end text-sm font-medium break-words text-[var(--color-ink-body)]"
            : "text-end text-xs text-[var(--color-muted)]"
        }
      >
        {hasValue ? ltr ? <bdi dir="ltr">{value}</bdi> : value : emptyLabel}
      </dd>
    </div>
  );
}

function IdentityChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-xs font-medium text-[var(--color-ink-body)]">
      <span className="shrink-0 text-[var(--color-muted)]" aria-hidden>
        {icon}
      </span>
      {children}
    </span>
  );
}

const editLinkBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs font-semibold " +
  "text-[var(--color-brand-orange)] transition-colors duration-[var(--dur-fast)] " +
  "hover:bg-[var(--color-brand-50)] focus-visible:outline-none focus-visible:ring-2 " +
  "focus-visible:ring-[var(--color-brand-orange)]/30";

// ── Page ──────────────────────────────────────────────────────────────────────

interface ProviderAccountPageProps {
  /** Dashboard-specific read-only sections, shown under the identity banner. */
  extraSections?: ReactNode;
  /**
   * Shows the working-hours section. Only the workshop role may call
   * `PUT /api/profile/working-days` (scrap gets a 400).
   */
  showWorkingHours?: boolean;
}

export function ProviderAccountPage({
  extraSections,
  showWorkingHours = false,
}: ProviderAccountPageProps = {}) {
  const { t } = useTranslation();
  const [editOpen, setEditOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

  const profileQuery = useAccountProfileQuery();
  const profile = profileQuery.data;

  // ── Loading ──────────────────────────────────────────────────────────────────

  if (profileQuery.isLoading) {
    return (
      <div className="provider-fade-up space-y-6" aria-busy="true">
        <ProviderSkeleton variant="block" height={48} />
        <ProviderSkeleton variant="block" height={120} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
          <ProviderSkeleton variant="block" height={320} />
          <ProviderSkeleton variant="block" height={320} />
        </div>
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
  const phone = formatSaudiMobile(profile.phoneNumber);
  const notAdded = t("accountProfile.notAdded");
  const hasRating = profile.rating !== null && (profile.ratingCount ?? 0) > 0;

  return (
    <div className="provider-fade-up space-y-6">
      <ProviderPageHeader
        icon={<User className="h-5 w-5" aria-hidden />}
        title={t("accountProfile.title")}
        subtitle={t("accountProfile.subtitle")}
      />

      {/* ── Identity banner ─────────────────────────────────────────────── */}
      <ProviderCard style={{ animationDelay: "40ms" }}>
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-start">
          <ProfileImageUpload fallbackInitial={initial} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-[var(--font-display)] font-bold break-words text-[var(--color-ink-body)]">
              {profile.fullName || "—"}
            </h2>
            <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
              {phone && (
                <IdentityChip icon={<Phone className="h-3.5 w-3.5" />}>
                  <bdi dir="ltr">{phone}</bdi>
                </IdentityChip>
              )}
              {profile.email && (
                <IdentityChip icon={<Mail className="h-3.5 w-3.5" />}>
                  <bdi dir="ltr" className="truncate">
                    {profile.email}
                  </bdi>
                </IdentityChip>
              )}
              {hasRating && (
                <IdentityChip icon={<Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}>
                  {t("accountProfile.ratingValue", {
                    rating: profile.rating?.toFixed(1),
                    total: profile.ratingCount ?? 0,
                  })}
                </IdentityChip>
              )}
            </div>
          </div>
        </div>
      </ProviderCard>

      {extraSections}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        {/* ── Locations (main column) ─────────────────────────────────────── */}
        <ProviderAddressesSection style={{ animationDelay: "70ms" }} />

        {/* ── Side column ─────────────────────────────────────────────────── */}
        <div className="space-y-6">
          <ProviderCard as="section" className="p-5" style={{ animationDelay: "100ms" }}>
            <SectionHeading
              icon={<IdCard className="h-4 w-4" />}
              title={t("accountProfile.accountSection")}
              action={
                <button type="button" onClick={() => setEditOpen(true)} className={editLinkBtn}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  {t("accountProfile.editBtn")}
                </button>
              }
            />
            <dl className="divide-y divide-[var(--color-divider)]">
              <DetailRow
                label={t("accountProfile.fullName")}
                value={profile.fullName}
                emptyLabel={notAdded}
              />
              <DetailRow
                label={t("accountProfile.identityNumber")}
                value={profile.identityNumber}
                ltr
                emptyLabel={notAdded}
              />
              <DetailRow
                label={t("accountProfile.phoneNumber")}
                value={phone}
                ltr
                emptyLabel={notAdded}
              />
              <DetailRow
                label={t("accountProfile.city")}
                value={profile.city}
                emptyLabel={notAdded}
              />
              <DetailRow
                label={t("accountProfile.address")}
                value={profile.address}
                emptyLabel={notAdded}
              />
            </dl>
          </ProviderCard>

          {showWorkingHours && (
            <WorkingHoursCard profile={profile} style={{ animationDelay: "115ms" }} />
          )}

          <ProviderCard as="section" className="p-5" style={{ animationDelay: "130ms" }}>
            <SectionHeading
              icon={<ShieldCheck className="h-4 w-4" />}
              title={t("accountProfile.securitySection")}
            />
            <p className="mb-4 text-xs leading-5 text-[var(--color-muted)]">
              {t("accountProfile.securityDescription")}
            </p>
            <div className="flex flex-col gap-2">
              <AccountSecurityActions
                currentPhone={profile.phoneNumber}
                buttonClassName="w-full justify-center"
              />
            </div>
          </ProviderCard>
        </div>
      </div>

      {editOpen && (
        <AccountProfileEditDialog
          profile={profile}
          onClose={() => setEditOpen(false)}
          onChangePhone={() => {
            setEditOpen(false);
            setPhoneOpen(true);
          }}
        />
      )}
      {phoneOpen && (
        <ChangePhoneDialog currentPhone={profile.phoneNumber} onClose={() => setPhoneOpen(false)} />
      )}
    </div>
  );
}
