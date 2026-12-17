/**
 * @file ProviderAddressCard.tsx
 *
 * One of the signed-in provider's locations, shown as a card with a static
 * map preview (the addresses module's `AddressMiniMap`, mounted only near the
 * viewport), the location name, national short number, description, a link
 * that opens the spot in Google Maps, and edit/delete actions. Raw
 * coordinates are not printed: the map and the link carry them.
 */
import { ExternalLink, MapPin, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AddressMiniMap } from "@modules/addresses/components/AddressMiniMap";
import { useInViewport } from "@modules/addresses/hooks/useInViewport";
import type { Address } from "@modules/addresses/types";

interface ProviderAddressCardProps {
  address: Address;
  onEdit: (address: Address) => void;
  onDelete: (address: Address) => void;
}

function googleMapsUrl(address: Address): string {
  return `https://www.google.com/maps?q=${address.latitude},${address.longitude}`;
}

const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] " +
  "transition-colors duration-[var(--dur-fast)] focus-visible:outline-none focus-visible:ring-2 " +
  "focus-visible:ring-[var(--color-brand-orange)]/30";

export function ProviderAddressCard({ address, onEdit, onDelete }: ProviderAddressCardProps) {
  const { t } = useTranslation();
  const { ref, inView } = useInViewport<HTMLDivElement>();

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-[var(--color-surface)] transition-shadow duration-[var(--dur-fast)] hover:shadow-[var(--shadow-provider-sm)]">
      <div ref={ref} className="relative h-36 w-full shrink-0 bg-[var(--color-surface-2)]">
        {inView ? (
          <AddressMiniMap
            latitude={address.latitude}
            longitude={address.longitude}
            alt={t("addresses.card.miniMapAlt", { title: address.title })}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <MapPin className="h-6 w-6 text-[var(--color-muted)]" aria-hidden />
          </div>
        )}
        {address.shortNumber && (
          <span
            dir="ltr"
            title={t("accountProfile.addresses.shortNumber")}
            className="absolute start-3 top-3 z-[401] rounded-full bg-[var(--color-surface)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-body)] shadow-[var(--shadow-provider-sm)]"
          >
            {address.shortNumber}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3
          className="truncate text-sm font-semibold text-[var(--color-ink-body)]"
          title={address.title}
        >
          {address.title}
        </h3>
        {address.description && (
          <p
            className="line-clamp-2 text-xs leading-5 text-[var(--color-muted)]"
            title={address.description}
          >
            {address.description}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <a
            href={googleMapsUrl(address)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] text-xs font-medium text-[var(--color-brand-orange)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/30 focus-visible:outline-none"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            {t("accountProfile.addresses.openInMaps")}
          </a>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(address)}
              aria-label={`${t("accountProfile.addresses.edit")} — ${address.title}`}
              title={t("accountProfile.addresses.edit")}
              className={`${iconBtn} hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink-body)]`}
            >
              <Pencil className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onDelete(address)}
              aria-label={`${t("accountProfile.addresses.delete")} — ${address.title}`}
              title={t("accountProfile.addresses.delete")}
              className={`${iconBtn} hover:bg-[var(--color-danger-500)]/10 hover:text-[var(--color-danger-500)]`}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
