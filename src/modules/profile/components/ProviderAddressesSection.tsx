/**
 * @file ProviderAddressesSection.tsx
 *
 * Provider-styled "locations" section for {@link ProviderAccountPage} (and
 * the scrap profile). Lists the signed-in provider's own addresses as map
 * cards (server-side `FilterBy=userId` — the
 * only scoping the real `/api/Addresses` endpoint supports, see
 * `AddressesPage.tsx`), with an "add address" action and inline
 * create/edit/delete via the reused addresses module hooks.
 *
 * Purely additive: does not touch `src/modules/addresses/*` beyond importing
 * its reusable hooks/schema/api/map picker.
 */
import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { MapPin, Plus, Loader2 } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderCard, ProviderSkeleton, ProviderEmptyState, ProviderDialog } from "@shared/provider-ui";
import { useAppSelector } from "@app/store";
import { useAddressesList, useDeleteAddress } from "@modules/addresses/hooks/useAddressesQueries";
import type { Address } from "@modules/addresses/types";
import { ProviderAddressCard } from "./ProviderAddressCard";
import { ProviderAddressDialog } from "./ProviderAddressDialog";

interface ProviderAddressesSectionProps {
  style?: CSSProperties;
}

export function ProviderAddressesSection({ style }: ProviderAddressesSectionProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const userId = useAppSelector((state) => state.auth.user?.id);

  const addressesQuery = useAddressesList(userId ? { filterBy: "userId", filterValue: userId } : {});
  const deleteMutation = useDeleteAddress();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selectedAddress, setSelectedAddress] = useState<Address | undefined>();
  const [addressToDelete, setAddressToDelete] = useState<Address | null>(null);

  const openCreate = () => {
    setDialogMode("create");
    setSelectedAddress(undefined);
    setDialogOpen(true);
  };

  const openEdit = (address: Address) => {
    setDialogMode("edit");
    setSelectedAddress(address);
    setDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!addressToDelete) return;
    try {
      await deleteMutation.mutateAsync(addressToDelete.id);
      toast.success(t("accountProfile.addresses.deleteSuccess"));
      setAddressToDelete(null);
    } catch {
      toast.error(t("accountProfile.addresses.deleteFailed"));
    }
  };

  const items = addressesQuery.data?.items ?? [];
  const total = addressesQuery.data?.total ?? items.length;
  const isEmpty = addressesQuery.isSuccess && items.length === 0;

  return (
    <ProviderCard as="section" style={style} aria-labelledby="provider-addresses-title">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand-50)] text-[var(--color-brand-orange)]"
            aria-hidden
          >
            <MapPin className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2
              id="provider-addresses-title"
              className="flex items-center gap-2 text-base font-semibold text-[var(--color-ink-body)]"
            >
              {t("accountProfile.addresses.sectionTitle")}
              {items.length > 0 && (
                <span className="rounded-full bg-[var(--color-surface-2)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                  {total}
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              {t("accountProfile.addresses.sectionSubtitle")}
            </p>
          </div>
        </div>
        {/* The empty state carries its own "add" call to action. */}
        {!isEmpty && (
          <button
            type="button"
            onClick={openCreate}
            className="flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-brand-orange)] px-3 text-xs font-semibold text-white shadow-[var(--shadow-provider-sm)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-brand-orange-hover,#E3460F)]"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {t("accountProfile.addresses.add")}
          </button>
        )}
      </div>

      {addressesQuery.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          <ProviderSkeleton variant="block" height={236} />
          <ProviderSkeleton variant="block" height={236} />
        </div>
      ) : addressesQuery.isError ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-[var(--color-muted)]">{t("addresses.error")}</p>
          <button
            type="button"
            onClick={() => void addressesQuery.refetch()}
            className="text-sm font-medium text-[var(--color-brand-orange)] hover:underline"
          >
            {t("common.errorRetry")}
          </button>
        </div>
      ) : items.length === 0 ? (
        <ProviderEmptyState
          icon={<MapPin className="h-8 w-8" aria-hidden />}
          title={t("accountProfile.addresses.emptyTitle")}
          description={t("accountProfile.addresses.emptyDescription")}
          action={
            <button
              type="button"
              onClick={openCreate}
              className="flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-brand-orange)] px-5 text-sm font-semibold text-white shadow-[var(--shadow-provider-sm)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-brand-orange-hover,#E3460F)]"
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t("accountProfile.addresses.add")}
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
          {items.map((address) => (
            <ProviderAddressCard
              key={address.id}
              address={address}
              onEdit={openEdit}
              onDelete={setAddressToDelete}
            />
          ))}
        </div>
      )}

      {dialogOpen && (
        <ProviderAddressDialog
          mode={dialogMode}
          address={selectedAddress}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
        />
      )}

      {addressToDelete && (
        <ProviderDialog
          open={!!addressToDelete}
          onOpenChange={(open) => !open && !deleteMutation.isPending && setAddressToDelete(null)}
          title={t("accountProfile.addresses.deleteConfirmTitle")}
          description={t("addresses.deleteConfirm.description", { name: addressToDelete.title })}
          size="sm"
          footer={
            <>
              <button
                type="button"
                onClick={() => setAddressToDelete(null)}
                disabled={deleteMutation.isPending}
                className="flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-ink-body)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleteMutation.isPending}
                className="flex h-[var(--size-input-h)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-danger-500)] px-5 text-sm font-semibold text-white shadow-[var(--shadow-provider-sm)] transition-colors duration-[var(--dur-fast)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {t("accountProfile.addresses.deleteConfirm")}
              </button>
            </>
          }
        >
          <p className="sr-only">{t("accountProfile.addresses.deleteConfirmTitle")}</p>
        </ProviderDialog>
      )}
    </ProviderCard>
  );
}
