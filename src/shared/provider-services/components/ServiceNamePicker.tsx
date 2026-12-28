/**
 * Picks the name of a new offering from the names managed in admin «إدارة
 * المسميات», shown as the same tree. Any level can be picked. Search lists the
 * matches flat, each with its place in the tree.
 *
 * A name the provider already offers can't be picked: the backend accepts one
 * offering per name and answers a second one with 409.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, Folder, Info, Package, Search, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { ProviderDialog, ProviderEmptyState, ProviderSkeleton } from "@shared/provider-ui";
import {
  buildServiceNameSections,
  flattenNames,
  searchNames,
  type ServiceNameNode,
} from "../lib/serviceNameTree";
import type { ServiceCatalogItem } from "../types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  names: ServiceCatalogItem[] | undefined;
  isError: boolean;
  onRetry: () => void;
  /** Heading of the names reserved to this provider's type. */
  ownTypeLabel: string;
  /** Names the provider already offers. */
  existingServiceIds: ReadonlySet<string>;
  onSelect: (service: ServiceCatalogItem) => void;
}

export function ServiceNamePicker({
  open,
  onOpenChange,
  names,
  isError,
  onRetry,
  ownTypeLabel,
  existingServiceIds,
  onSelect,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const searching = query.trim() !== "";

  const sections = useMemo(() => buildServiceNameSections(names ?? []), [names]);
  const branchIds = useMemo(
    () =>
      sections
        .flatMap((section) => flattenNames(section.roots))
        .filter((node) => node.children.length > 0)
        .map((node) => node.item.id),
    [sections],
  );
  const shown = searching
    ? sections
        .map((section) => ({ ...section, roots: searchNames(section.roots, query) }))
        .filter((section) => section.roots.length > 0)
    : sections;
  const allExpanded = branchIds.every((id) => expanded.has(id));
  const hasUsedName = (names ?? []).some((item) => existingServiceIds.has(item.id));

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const renderNode = (node: ServiceNameNode) => {
    const { item, path, children } = node;
    const isBranch = children.length > 0;
    const isOpen = !searching && expanded.has(item.id);
    const isUsed = existingServiceIds.has(item.id);
    const Icon = isBranch ? Folder : Tag;
    return (
      <li key={item.id}>
        <div className="flex items-center gap-1 px-2 py-0.5">
          {!searching &&
            (isBranch ? (
              <button
                type="button"
                aria-expanded={isOpen}
                aria-label={t("providerService.namePicker.branches", { name: item.name })}
                onClick={() => toggle(item.id)}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]"
              >
                {isOpen ? (
                  <ChevronDown aria-hidden className="size-4" />
                ) : (
                  <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
                )}
              </button>
            ) : (
              <span aria-hidden className="w-9 shrink-0" />
            ))}
          <button
            type="button"
            disabled={isUsed}
            onClick={() => onSelect(item)}
            className={cn(
              "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-start text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]",
              isUsed ? "cursor-not-allowed" : "cursor-pointer hover:bg-[var(--color-surface-2)]",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-4 shrink-0",
                isBranch ? "text-[var(--color-brand-600)]" : "text-[var(--color-muted)]",
              )}
            />
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block break-words",
                  isBranch && "font-semibold",
                  isUsed ? "text-[var(--color-muted)]" : "text-[var(--color-ink-body)]",
                )}
              >
                <bdi>{item.name}</bdi>
              </span>
              {searching && path.length > 0 && (
                <span className="block text-xs break-words text-[var(--color-muted)]">
                  {t("providerService.namePicker.under", { path: path.join(" / ") })}
                </span>
              )}
              {isUsed && (
                <span className="flex items-center gap-1 text-xs text-[var(--color-ink-secondary)]">
                  <Check aria-hidden className="size-3.5 shrink-0" />
                  {t("providerService.namePicker.used")}
                </span>
              )}
            </span>
          </button>
        </div>
        {isBranch && isOpen && (
          <ul className="ms-6 border-s border-[var(--color-divider)]">
            {children.map(renderNode)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <ProviderDialog
      open={open}
      onOpenChange={onOpenChange}
      blurBackdrop
      title={t("providerService.namePicker.title")}
      description={t("providerService.namePicker.subtitle")}
      size="md"
    >
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center">
          <Search
            aria-hidden
            className="pointer-events-none absolute start-3 h-4 w-4 shrink-0 text-[var(--color-muted)]"
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("providerService.namePicker.search")}
            aria-label={t("providerService.namePicker.search")}
            className="h-[var(--size-input-h)] w-full rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] ps-10 pe-3 text-sm text-[var(--color-ink-body)] transition-colors duration-[var(--dur-fast)] outline-none placeholder:text-[var(--color-muted)] focus-visible:border-[var(--color-brand-orange)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/20"
          />
        </div>

        {hasUsedName && (
          <p className="flex items-start gap-2 text-xs text-[var(--color-ink-secondary)]">
            <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            {t("providerService.namePicker.usedHint")}
          </p>
        )}

        {!searching && branchIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(new Set(allExpanded ? [] : branchIds))}
            className="self-end text-xs text-[var(--color-ink-secondary)]"
          >
            {t(
              allExpanded
                ? "providerService.namePicker.collapseAll"
                : "providerService.namePicker.expandAll",
            )}
          </Button>
        )}

        <div className="max-h-[380px] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-divider)]">
          {names === undefined && !isError && (
            <div className="space-y-2 p-3">
              {[1, 2, 3, 4].map((i) => (
                <ProviderSkeleton key={i} variant="block" height={40} />
              ))}
            </div>
          )}

          {names === undefined && isError && (
            <div role="alert" className="flex flex-col items-center gap-3 p-6 text-center">
              <p className="text-sm text-[var(--color-danger-500)]">
                {t("providerService.namePicker.error")}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                {t("common.retry")}
              </Button>
            </div>
          )}

          {names !== undefined && shown.length === 0 && (
            <div className="p-4">
              <ProviderEmptyState
                icon={<Package className="h-8 w-8" aria-hidden />}
                title={t(
                  searching
                    ? "providerService.namePicker.noResults"
                    : "providerService.namePicker.empty",
                )}
                description={t("providerService.namePicker.missingHint")}
              />
            </div>
          )}

          {shown.map((section) => (
            <section key={section.key}>
              <h3 className="sticky top-0 z-10 border-b border-[var(--color-divider)] bg-[var(--color-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)]">
                {section.key === "own" ? ownTypeLabel : t("providerService.namePicker.general")}
              </h3>
              <ul className="py-1">{section.roots.map(renderNode)}</ul>
            </section>
          ))}
        </div>
      </div>
    </ProviderDialog>
  );
}
