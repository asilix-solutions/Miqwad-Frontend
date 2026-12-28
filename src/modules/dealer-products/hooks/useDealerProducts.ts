/**
 * Server state of «منتجات التجار». Silent: the components own every message.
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
import type { Service, ServiceCategoryRef } from "@modules/services/service.types";
import type { ProductChanges } from "../lib/productForm";
import { runMoves, SCOPE_TYPE, type ProductScope } from "../lib/productBoard";

const productsKey = [...serviceEntityKeys.all, "flat"] as const;

export function useProductsQuery() {
  return useQuery({
    queryKey: productsKey,
    queryFn: async () => (await serviceApi.listAll()).items,
    retry: retryTransient,
  });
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
export async function patchProducts(qc: QueryClient, change: (products: Service[]) => Service[]) {
  await qc.cancelQueries({ queryKey: productsKey });
  qc.setQueryData<Service[]>(productsKey, (products) => products && change(products));
}

interface MoveInput {
  products: Service[];
  target: ProductScope;
  onProgress?: (done: number) => void;
}

export function useMoveProductsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ products, target, onProgress }: MoveInput) =>
      runMoves(
        products,
        (product) => serviceApi.update(product.id, { type: SCOPE_TYPE[target] }),
        onProgress,
      ),
    onSuccess: ({ moved }, { target }) => {
      const ids = new Set(moved.map((product) => product.id));
      return patchProducts(qc, (products) =>
        products.map((product) =>
          ids.has(product.id) ? { ...product, type: SCOPE_TYPE[target] } : product,
        ),
      );
    },
    onSettled: () => invalidateServiceLists(qc),
  });
}

export interface ProductDraft {
  name: string;
  scope: ProductScope;
  categories: ServiceCategoryRef[];
}

export function useAddProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, scope, categories }: ProductDraft) =>
      serviceApi.create({
        name,
        parentServiceId: null,
        type: SCOPE_TYPE[scope],
        categoryIds: categories.map((category) => category.id),
      }),
    onSuccess: (created, { categories }) =>
      patchProducts(qc, (products) => [{ ...created, categories }, ...products]),
    onSettled: () => invalidateServiceLists(qc),
  });
}

/** Sends only what changed; `serviceApi.update` resends the rest from the stored product. */
export function useEditProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: ProductChanges }) =>
      serviceApi.update(id, {
        name: changes.name,
        type: changes.scope && SCOPE_TYPE[changes.scope],
        addCategoryIds: changes.addCategories?.map((category) => category.id),
        removeCategoryIds: changes.removeCategories?.map((category) => category.id),
      }),
    onSuccess: (_, { id, changes }) =>
      patchProducts(qc, (products) =>
        products.map((product) =>
          product.id === id
            ? {
                ...product,
                name: changes.name ?? product.name,
                type: changes.scope ? SCOPE_TYPE[changes.scope] : product.type,
                categories: [
                  ...product.categories.filter(
                    ({ id: categoryId }) =>
                      ![...(changes.removeCategories ?? []), ...(changes.addCategories ?? [])].some(
                        (category) => category.id === categoryId,
                      ),
                  ),
                  ...(changes.addCategories ?? []),
                ],
              }
            : product,
        ),
      ),
    onSettled: () => invalidateServiceLists(qc),
  });
}

export function useRemoveProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => serviceApi.remove(id),
    onSuccess: (_, id) =>
      patchProducts(qc, (products) => products.filter((product) => product.id !== id)),
    onSettled: () => invalidateServiceLists(qc),
  });
}
