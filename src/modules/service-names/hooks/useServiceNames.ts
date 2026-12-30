/**
 * Server state of «إدارة المسميات». Silent: the components own every message.
 * The list is one read of the whole catalogue, kept under the services tree key
 * so a change here also refreshes «التصنيفات والخدمات», and the other way round.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { categoriesApi } from "@modules/services/api/categoriesApi";
import { serviceApi } from "@modules/services/api/serviceApi";
import {
  invalidateServiceLists,
  serviceEntityKeys,
} from "@modules/services/hooks/useServicesAdminQueries";
import type { ServiceUpdateInput } from "@modules/services/lib/serviceAdapter";
import type { Service, ServiceCategoryRef } from "@modules/services/service.types";
import { AppError } from "@shared/types/api";
import { branchesToCheck, mapInParallel, planRemoval, removeDeepestFirst } from "../lib/bulkRemove";
import { buildNameTree, type NameNode } from "../lib/nameTree";
import { NAME_TYPE_CODE, type NameType } from "../lib/nameTypes";

const namesKey = [...serviceEntityKeys.all, "flat"] as const;

const fetchNames = async () => (await serviceApi.listAll()).items;

export function useNamesQuery() {
  return useQuery({ queryKey: namesKey, queryFn: fetchNames, retry: retryTransient });
}

/** Every category, not just the first page. Under "categories" so category edits refresh it. */
export function useAllCategoriesQuery() {
  return useQuery({
    queryKey: ["categories", "parents", "all-names"],
    queryFn: async (): Promise<ServiceCategoryRef[]> => {
      const pageSize = 100;
      const first = await categoriesApi.list({ pageNumber: 1, pageSize });
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
          categoriesApi.list({ pageNumber: index + 2, pageSize }),
        ),
      );
      return [first, ...rest]
        .flatMap((page) => page.items)
        .map((category) => ({ id: category.id, name: category.nameAr }));
    },
    retry: retryTransient,
  });
}

/** Shows what the server has just confirmed; the refetch that follows stays the truth. */
async function patchNames(qc: QueryClient, change: (services: Service[]) => Service[]) {
  await qc.cancelQueries({ queryKey: namesKey });
  qc.setQueryData<Service[]>(namesKey, (services) => services && change(services));
}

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
      patchNames(qc, (services) => [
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
      patchNames(qc, (services) =>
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
      await patchNames(qc, (services) => services.filter((service) => service.id !== id));
    },
    onSettled: () => invalidateServiceLists(qc),
  });
}

/**
 * Which of the picked names can go, from a fresh list. Read once per dialog: its
 * key is outside the services keys so the delete itself does not run it again.
 */
export function useRemovalPlanQuery(ids: readonly number[], type: NameType) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["service-names", "removal-plan", type, ids],
    queryFn: async () => {
      const services = await qc.fetchQuery({
        queryKey: namesKey,
        queryFn: fetchNames,
        staleTime: 0,
      });
      const tree = buildNameTree(services, NAME_TYPE_CODE[type]);
      const details = await mapInParallel(branchesToCheck(tree, ids), ({ service }) =>
        serviceApi.getDetails(service.id),
      );
      return planRemoval(tree, ids, new Map(details.map((item) => [item.id, item])));
    },
    retry: retryTransient,
    staleTime: Infinity,
    gcTime: 0,
  });
}

/** Someone else deleting it first is the result that was asked for. */
async function removeUnlessGone(id: number) {
  try {
    await serviceApi.remove(id);
  } catch (error) {
    if (!(error instanceof AppError && error.status === 404)) throw error;
  }
}

interface RemoveManyInput {
  nodes: NameNode[];
  onProgress: (done: number) => void;
}

/** Resolves even when some names fail; the outcome lists them. */
export function useRemoveNamesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ nodes, onProgress }: RemoveManyInput) =>
      removeDeepestFirst(nodes, removeUnlessGone, onProgress),
    onSuccess: async ({ removedIds }) => {
      const removed = new Set(removedIds);
      removed.forEach((id) => qc.removeQueries({ queryKey: detailsKey(id) }));
      await patchNames(qc, (services) => services.filter(({ id }) => !removed.has(id)));
    },
    onSettled: () => invalidateServiceLists(qc),
  });
}
