/** The dealer's name list for a new product; see `ServiceNamePicker`. */
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { ServiceNamePicker } from "@shared/provider-services";
import { useServiceCatalogQuery } from "../hooks/useDealerQueries";

type Props = Pick<
  ComponentProps<typeof ServiceNamePicker>,
  "open" | "onOpenChange" | "existingServiceIds" | "onSelect"
>;

export function ServicePicker(props: Props) {
  const { t } = useTranslation();
  const namesQuery = useServiceCatalogQuery();
  return (
    <ServiceNamePicker
      {...props}
      names={namesQuery.data}
      isError={namesQuery.isError}
      onRetry={() => void namesQuery.refetch()}
      ownTypeLabel={t("providerService.namePicker.dealer")}
    />
  );
}
