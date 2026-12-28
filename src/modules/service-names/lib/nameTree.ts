/** Pure rules of one type's tree: building, walking, searching and what a drop may do. */
import type { Service } from "@modules/services/service.types";
import { searchProducts } from "@modules/dealer-products/lib/productBoard";

export interface NameNode {
  service: Service;
  parent: NameNode | null;
  children: NameNode[];
  /** 0 for a main name. */
  depth: number;
}

export interface NameTree {
  roots: NameNode[];
  byId: ReadonlyMap<number, NameNode>;
}

/**
 * The active names of one type. A name whose parent is inactive or belongs to
 * another type is shown as a main name, so it is never lost from view.
 */
export function buildNameTree(services: Service[], type: number): NameTree {
  const byId = new Map<number, NameNode>();
  for (const service of services) {
    if (service.isActive && service.type === type) {
      byId.set(service.id, { service, parent: null, children: [], depth: 0 });
    }
  }
  const roots: NameNode[] = [];
  for (const node of byId.values()) {
    const { parentServiceId } = node.service;
    node.parent = (parentServiceId !== null && byId.get(parentServiceId)) || null;
    (node.parent?.children ?? roots).push(node);
  }
  const setDepth = (nodes: NameNode[], depth: number) => {
    for (const node of nodes) {
      node.depth = depth;
      setDepth(node.children, depth + 1);
    }
  };
  setDepth(roots, 0);
  return { roots, byId };
}

/** From the main name down to the direct parent. */
export function ancestorsOf(node: NameNode): NameNode[] {
  const ancestors: NameNode[] = [];
  for (let next = node.parent; next; next = next.parent) ancestors.unshift(next);
  return ancestors;
}

/** True for the node itself and anything below it. */
export function isWithin(node: NameNode, branch: NameNode): boolean {
  for (let next: NameNode | null = node; next; next = next.parent) {
    if (next === branch) return true;
  }
  return false;
}

/** Rows to draw, top to bottom, with only the expanded branches opened. */
export function visibleNodes(roots: NameNode[], expanded: ReadonlySet<number>): NameNode[] {
  return roots.flatMap((node) => [
    node,
    ...(expanded.has(node.service.id) ? visibleNodes(node.children, expanded) : []),
  ]);
}

export function branchIds(tree: NameTree): number[] {
  return [...tree.byId.values()]
    .filter((node) => node.children.length > 0)
    .map((node) => node.service.id);
}

/** Same matching as «منتجات التجار»: hamza, case and word order do not matter. */
export function searchTree(tree: NameTree, query: string): NameNode[] {
  const nodes = visibleNodes(tree.roots, new Set(tree.byId.keys()));
  const found = new Set(
    searchProducts(
      // Names only: a match on a category would look unrelated to the typed text.
      nodes.map(({ service }) => ({ ...service, categories: [] })),
      query,
    ).map((service) => service.id),
  );
  return nodes.filter((node) => found.has(node.service.id));
}

/** `parent` null makes it a main name. Refuses its own branch and where it already is. */
export function canMoveUnder(node: NameNode, parent: NameNode | null): boolean {
  // The stored link, not the drawn one: a hidden parent can be cleared too.
  if (parent === null) return node.service.parentServiceId !== null;
  return parent !== node.parent && !isWithin(parent, node);
}

/** DOM id of a row, so the keyboard can move focus to it. */
export function rowId(id: number): string {
  return `service-name-${id}`;
}
