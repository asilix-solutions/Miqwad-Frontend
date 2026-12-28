/** The salvage provider's name list for a new part; see `ServiceNamePicker`. */
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { ServiceNamePicker } from "@shared/provider-services";
import { useScrapServiceCatalogQuery } from "../hooks/useScrapPartsQueries";

type Props = Pick<
  ComponentProps<typeof ServiceNamePicker>,
  "open" | "onOpenChange" | "existingServiceIds" | "onSelect"
>;

export function PartServicePicker(props: Props) {
  const { t } = useTranslation();
  const namesQuery = useScrapServiceCatalogQuery();
  return (
    <ServiceNamePicker
      {...props}
      names={namesQuery.data}
      isError={namesQuery.isError}
      onRetry={() => void namesQuery.refetch()}
      ownTypeLabel={t("providerService.namePicker.salvage")}
    />
  );
}
