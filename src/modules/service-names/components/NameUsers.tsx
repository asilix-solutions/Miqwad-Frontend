/** Providers offering a name: the short list in the details, and the full one in a dialog. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { foldText } from "@modules/dealer-products/lib/productBoard";
import type { ServiceUser } from "@modules/services/service.types";
import type { NameType } from "../lib/nameTypes";

export function NameUserList({ users }: { users: ServiceUser[] }) {
  const { t } = useTranslation();
  return (
    <ul>
      {users.map((user, index) => {
        const name = user.name.trim() || t("serviceNames.users.unnamed");
        return (
          // The backend sends no id, and two providers may share a name.
          <li key={index} className="flex min-h-12 items-center gap-3 py-1.5">
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-navy-50)] text-sm font-bold text-[var(--color-brand-blue)]"
            >
              {[...name][0]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">
                <bdi>{name}</bdi>
              </span>
              {user.address && (
                <span className="block truncate text-xs text-[var(--color-muted)]">
                  <bdi>{user.address}</bdi>
                </span>
              )}
            </span>
            <span className="shrink-0 text-xs text-[var(--color-ink-secondary)]">
              {t("serviceNames.users.offers", { count: user.offersCount })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface Props {
  name: string;
  type: NameType;
  users: ServiceUser[];
  onClose: () => void;
}

export function NameUsersDialog({ name, type, users, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const wanted = foldText(query);
  const shown = users.filter((user) => foldText(user.name).includes(wanted));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden rounded-[var(--radius-xl)] border-[var(--color-divider)] bg-[var(--color-surface)] p-0 sm:max-w-[560px]"
      >
        <DialogHeader className="gap-1.5 py-5 ps-6 pe-12 text-start sm:text-start">
          <DialogTitle className="leading-snug font-bold break-words">
            {t("serviceNames.users.dialogTitle", { name })}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t(`serviceNames.users.${type}`, { count: users.length })}
          </DialogDescription>
        </DialogHeader>
        <div className="relative mx-6 mb-2">
          <Search
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("serviceNames.users.search")}
            aria-label={t("serviceNames.users.search")}
            className="h-10 w-full rounded-[var(--radius-sm)] border border-transparent bg-[var(--color-app-bg)] ps-10 pe-3 text-sm outline-none focus-visible:border-[var(--color-brand-orange)]"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          {shown.length > 0 ? (
            <NameUserList users={shown} />
          ) : (
            <p className="py-10 text-center text-sm text-[var(--color-muted)]">
              {t("serviceNames.users.noResults")}
            </p>
          )}
        </div>
        <div className="border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("serviceNames.users.close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
