/**
 * Server state of «إدارة المسميات». Silent: the components own every message.
 * Shares the flat catalogue list with «منتجات التجار», so either section shows
 * what the other one changed.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { patchProducts } from "@modules/dealer-products/hooks/useDealerProducts";
import { serviceApi } from "@modules/services/api/serviceApi";
import {
  invalidateServiceLists,
  serviceEntityKeys,
} from "@modules/services/hooks/useServicesAdminQueries";
import type { ServiceUpdateInput } from "@modules/services/lib/serviceAdapter";
import type { ServiceCategoryRef } from "@modules/services/service.types";

export { useProductsQuery as useNamesQuery } from "@modules/dealer-products/hooks/useDealerProducts";

const detailsKey = (id: number) => [...serviceEntityKeys.all, "details", id] as const;

/** Who uses the name and whether it can be deleted. */
export function useNameDetailsQuery(id: number) {
  return useQuery({
    queryKey: detailsKey(id),
    queryFn: () => serviceApi.getDetails(id),
    retry: retryTransient,
  });
}

interface AddInput {
  names: string[];
  type: number;
  parentServiceId: number | null;
  categories: ServiceCategoryRef[];
}

export function useAddNamesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ categories, ...input }: AddInput) =>
      serviceApi.createMany({ ...input, categoryIds: categories.map(({ id }) => id) }),
    onSuccess: (created, { type, parentServiceId, categories }) =>
      patchProducts(qc, (services) => [
        ...created.map((service) => ({ ...service, type, parentServiceId, categories })),
        ...services,
      ]),
    onSettled: () => invalidateServiceLists(qc),
  });
}

interface UpdateInput {
  id: number;
  changes: ServiceUpdateInput;
  /** The list after the edit, with names, to show until the refetch; omitted when unchanged. */
  categories?: ServiceCategoryRef[];
}

/** Rename, re-categorise or move; `serviceApi.update` resends everything not in `changes`. */
export function useUpdateNameMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: UpdateInput) => serviceApi.update(id, changes),
    onSuccess: (_, { id, changes, categories }) =>
      patchProducts(qc, (services) =>
        services.map((service) =>
          service.id === id
            ? {
                ...service,
                name: changes.name ?? service.name,
                categories: categories ?? service.categories,
                parentServiceId:
                  changes.parentServiceId === undefined
                    ? service.parentServiceId
                    : changes.parentServiceId,
              }
            : service,
        ),
      ),
    onSettled: () => invalidateServiceLists(qc),
  });
}

export function useRemoveNameMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => serviceApi.remove(id),
    onSuccess: async (_, id) => {
      // Before the refetch below: asking again for a deleted name is a certain 404.
      qc.removeQueries({ queryKey: detailsKey(id) });
      await patchProducts(qc, (services) => services.filter((service) => service.id !== id));
    },
    onSettled: () => invalidateServiceLists(qc),
  });
}
