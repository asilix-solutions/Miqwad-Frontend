/**
 * @file WorkingHoursCard.tsx
 *
 * Working days/hours of the signed-in workshop (`PUT /api/profile/working-days`,
 * WorkshopOwner-only). Shows the saved range as a short summary, or a clear
 * "not set yet" notice when the backend holds nothing — the editor's default
 * range is never presented as if it were saved. "Edit" expands the existing
 * {@link WorkingHoursSelector}, which saves on its own and closes on success.
 */

import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Pencil, X } from "lucide-react";
import { ProviderCard } from "@shared/provider-ui";
import type { AccountProfile } from "../types";
import { DAY_OPTIONS, formatTimeDisplay, parseWorkingDaysRange } from "../lib/workingHours";
import { WorkingHoursSelector } from "./WorkingHoursSelector";
import { SectionHeading } from "./SectionHeading";

interface WorkingHoursCardProps {
  profile: AccountProfile;
  style?: CSSProperties;
}

const linkBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs font-semibold " +
  "text-[var(--color-brand-orange)] transition-colors duration-[var(--dur-fast)] " +
  "hover:bg-[var(--color-brand-50)] focus-visible:outline-none focus-visible:ring-2 " +
  "focus-visible:ring-[var(--color-brand-orange)]/30";

export function WorkingHoursCard({ profile, style }: WorkingHoursCardProps) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(false);
  const lang = i18n.language.startsWith("ar") ? "ar" : "en";

  const isSet = !!profile.workingDays?.trim() && !!profile.workingHours?.trim();
  const range = parseWorkingDaysRange(profile.workingDays, profile.workingHours);
  const dayLabel = (code: string) => t(DAY_OPTIONS.find((o) => o.value === code)?.i18nKey ?? "");

  return (
    <ProviderCard as="section" className="p-5" style={style}>
      <SectionHeading
        icon={<Clock className="h-4 w-4" />}
        title={t("accountProfile.workingHours.sectionTitle")}
        action={
          editing ? (
            <button type="button" onClick={() => setEditing(false)} className={linkBtn}>
              <X className="h-3.5 w-3.5" aria-hidden />
              {t("common.cancel")}
            </button>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={linkBtn}>
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              {isSet ? t("accountProfile.workingHours.edit") : t("accountProfile.workingHours.set")}
            </button>
          )
        }
      />

      {editing ? (
        <WorkingHoursSelector onSaved={() => setEditing(false)} />
      ) : isSet ? (
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3">
            <dt className="text-xs text-[var(--color-muted)]">
              {t("accountProfile.workingHours.daysLabel")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--color-ink-body)]">
              {dayLabel(range.fromDay)} – {dayLabel(range.toDay)}
            </dd>
          </div>
          <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3">
            <dt className="text-xs text-[var(--color-muted)]">
              {t("accountProfile.workingHours.hoursLabel")}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--color-ink-body)]">
              <bdi>
                {formatTimeDisplay(range.fromTime, lang)} – {formatTimeDisplay(range.toTime, lang)}
              </bdi>
            </dd>
          </div>
        </dl>
      ) : (
        <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-divider)] p-3 text-sm text-[var(--color-muted)]">
          {t("accountProfile.workingHours.notSet")}
        </p>
      )}
    </ProviderCard>
  );
}
