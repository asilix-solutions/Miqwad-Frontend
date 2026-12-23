/**
 * Pure rules of the «منتجات التجار» board: which column a product name belongs
 * to, search, duplicates, what a drag carries, and running a move.
 */
import {
  SERVICE_TYPE_DEALER,
  SERVICE_TYPE_GENERAL,
  type Service,
} from "@modules/services/service.types";

export type ProductScope = "general" | "dealer";

export const PRODUCT_SCOPES: readonly ProductScope[] = ["general", "dealer"];

export const SCOPE_TYPE: Record<ProductScope, number> = {
  general: SERVICE_TYPE_GENERAL,
  dealer: SERVICE_TYPE_DEALER,
};

export function otherScope(scope: ProductScope): ProductScope {
  return scope === "general" ? "dealer" : "general";
}

/** Null for names reserved to another provider type (workshop, salvage…). */
export function scopeOf(service: Pick<Service, "type">): ProductScope | null {
  return PRODUCT_SCOPES.find((scope) => SCOPE_TYPE[scope] === service.type) ?? null;
}

export interface ProductBoard {
  general: Service[];
  dealer: Service[];
  /** Active names of other provider types, which have no column here. */
  otherCount: number;
}

/**
 * Splits the catalogue into the two columns. Inactive (deleted) names are left
 * out: providers cannot offer them and the API cannot reactivate them.
 * `recentIds` (latest first) lead their column so a move is visible where it landed.
 */
export function buildBoard(services: Service[], recentIds: readonly number[]): ProductBoard {
  const rank = new Map(recentIds.map((id, index) => [id, index]));
  const board: ProductBoard = { general: [], dealer: [], otherCount: 0 };
  for (const service of services) {
    if (!service.isActive) continue;
    const scope = scopeOf(service);
    if (scope) board[scope].push(service);
    else board.otherCount += 1;
  }
  const rankOf = (service: Service) => rank.get(service.id) ?? recentIds.length;
  const byRecency = (a: Service, b: Service) => rankOf(a) - rankOf(b);
  board.general.sort(byRecency);
  board.dealer.sort(byRecency);
  return board;
}

/** Folds case, diacritics and the Arabic letters people type interchangeably. */
export function foldText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}|ـ/gu, "")
    .replace(/ٱ/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Every typed word must appear in the name or in one of the categories. */
export function searchProducts(products: Service[], query: string): Service[] {
  const words = foldText(query).split(" ").filter(Boolean);
  if (words.length === 0) return products;
  return products.filter((product) => {
    const haystack = foldText(
      [product.name, ...product.categories.map((category) => category.name)].join(" "),
    );
    return words.every((word) => haystack.includes(word));
  });
}

/** Same name ignoring case and extra spaces; the backend requires unique names. */
export function findDuplicate(
  services: Service[],
  name: string,
  excludeId?: number,
): Service | undefined {
  const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  const wanted = key(name);
  if (!wanted) return undefined;
  return services.find(
    (service) => service.isActive && service.id !== excludeId && key(service.name) === wanted,
  );
}

/** Dragging a selected product carries its column's whole selection; any other goes alone. */
export function productsToMove(
  product: Service,
  column: Service[],
  selected: ReadonlySet<number>,
): Service[] {
  return selected.has(product.id) ? column.filter((item) => selected.has(item.id)) : [product];
}

export interface MoveFailure {
  product: Service;
  error: unknown;
}

export interface MoveOutcome {
  moved: Service[];
  failed: MoveFailure[];
}

/** Each product is a read and a write, so a few run side by side without flooding the API. */
export const MOVE_CONCURRENCY = 4;

/**
 * Moves every product and reports each one separately: the API has no bulk
 * endpoint, so one failure must neither stop nor hide the others.
 */
export async function runMoves(
  products: Service[],
  move: (product: Service) => Promise<void>,
  onProgress: (done: number) => void = () => {},
): Promise<MoveOutcome> {
  const errors = new Map<number, unknown>();
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < products.length) {
      const product = products[next];
      next += 1;
      try {
        await move(product);
      } catch (error) {
        errors.set(product.id, error);
      }
      done += 1;
      onProgress(done);
    }
  };
  await Promise.all(Array.from({ length: MOVE_CONCURRENCY }, worker));
  return {
    moved: products.filter((product) => !errors.has(product.id)),
    failed: products
      .filter((product) => errors.has(product.id))
      .map((product) => ({ product, error: errors.get(product.id) })),
  };
}
