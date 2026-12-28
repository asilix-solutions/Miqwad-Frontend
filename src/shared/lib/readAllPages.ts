/**
 * @file readAllPages.ts
 *
 * Reads a whole paged list. The backend caps `PageSize` at 100, so a screen that
 * filters or looks rows up in the browser needs every page, not only the first.
 */
import type { PaginatedResponse } from "@shared/types/api";

/** Largest page the API accepts. */
export const MAX_API_PAGE_SIZE = 100;
const PARALLEL_PAGES = 4;
/** Safety ceiling (10,000 rows) in case the server reports a wrong page count. */
const MAX_PAGES = 100;

/** Rows come back as one page, in server order; `total` stays the server's figure. */
export async function readAllPages<T extends { id: string | number }>(
  readPage: (pageNumber: number) => Promise<PaginatedResponse<T>>,
): Promise<PaginatedResponse<T>> {
  const first = await readPage(1);
  const lastPage = Math.min(first.totalPages, MAX_PAGES);
  // Keyed by id: a row created while reading shifts others onto the next page.
  const byId = new Map(first.items.map((item) => [item.id, item]));
  for (let start = 2; start <= lastPage; start += PARALLEL_PAGES) {
    const size = Math.min(PARALLEL_PAGES, lastPage - start + 1);
    const pages = await Promise.all(
      Array.from({ length: size }, (_, index) => readPage(start + index)),
    );
    for (const page of pages) for (const item of page.items) byId.set(item.id, item);
  }
  const items = [...byId.values()];
  return { items, page: 1, pageSize: items.length, total: first.total, totalPages: 1 };
}
