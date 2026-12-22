/**
 * @file InvoicePartyPicker.tsx
 * @description Searchable picker for the register's seller (dealer) or buyer filter.
 */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { InvoiceParty } from "../lib/adminInvoiceGroups";

const ALL = "all";

const TEXT = {
  dealer: {
    label: "adminInvoices.dealer",
    all: "adminInvoices.allDealers",
    search: "adminInvoices.searchDealer",
    noMatch: "adminInvoices.noDealerMatch",
    unnamed: "dealerFinance.admin.unnamedDealer",
  },
  buyer: {
    label: "invoices.buyer",
    all: "adminInvoices.allBuyers",
    search: "adminInvoices.searchBuyer",
    noMatch: "adminInvoices.noBuyerMatch",
    unnamed: "adminInvoices.unnamedBuyer",
  },
} as const;

interface InvoicePartyPickerProps {
  kind: keyof typeof TEXT;
  parties: InvoiceParty[];
  selectedId: number | null;
  /** Name for a selection that is not in `parties`. */
  selectedName: string | null;
  loading: boolean;
  onChange: (id: number | null) => void;
}

export function InvoicePartyPicker({
  kind,
  parties,
  selectedId,
  selectedName,
  loading,
  onChange,
}: InvoicePartyPickerProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const [search, setSearch] = useState("");
  const text = TEXT[kind];
  const term = search.trim().toLocaleLowerCase();

  const options: ComboboxOption[] = parties.map(({ id, name, count }) => ({
    value: String(id),
    label: name || t(text.unnamed, { id }),
    description: t("adminInvoices.invoiceCount", { count }),
  }));
  if (selectedId !== null && !parties.some(({ id }) => id === selectedId))
    options.unshift({
      value: String(selectedId),
      label: selectedName || t(text.unnamed, { id: selectedId }),
    });
  const visible = term
    ? options.filter(({ label }) => label.toLocaleLowerCase().includes(term))
    : [{ value: ALL, label: t(text.all) }, ...options];

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-72">
      <span id={labelId} className="text-sm font-medium text-[var(--color-ink-body)]">
        {t(text.label)}
      </span>
      <div role="group" aria-labelledby={labelId}>
        <Combobox
          options={visible}
          value={selectedId === null ? ALL : String(selectedId)}
          onValueChange={(value) => onChange(value === ALL ? null : Number(value))}
          onSearchChange={setSearch}
          placeholder={t(text.all)}
          searchPlaceholder={t(text.search)}
          emptyText={t(text.noMatch)}
          loading={loading}
          className="bg-[var(--color-surface)]"
        />
      </div>
    </div>
  );
}
