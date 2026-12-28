/**
 * The names a provider can offer, arranged like admin «إدارة المسميات»: one
 * tree for the provider's own type and one for the general names.
 */
import { foldText } from "@shared/lib/foldText";
import type { ServiceCatalogItem } from "../types";

export interface ServiceNameNode {
  item: ServiceCatalogItem;
  /** Names above it, main name first. */
  path: string[];
  children: ServiceNameNode[];
}

export interface ServiceNameSection {
  key: "own" | "general";
  roots: ServiceNameNode[];
}

/** A name whose parent is not in the same list is shown as a main name, so it is never lost. */
function buildTree(items: ServiceCatalogItem[]): ServiceNameNode[] {
  const nodes = new Map<string, ServiceNameNode>(
    items.map((item) => [item.id, { item, path: [], children: [] }]),
  );
  const roots: ServiceNameNode[] = [];
  for (const node of nodes.values()) {
    const { parentServiceId } = node.item;
    const parent = parentServiceId === null ? undefined : nodes.get(parentServiceId);
    (parent?.children ?? roots).push(node);
  }
  const setPath = (node: ServiceNameNode, path: string[]) => {
    node.path = path;
    for (const child of node.children) setPath(child, [...path, node.item.name]);
  };
  for (const root of roots) setPath(root, []);
  return roots;
}

/** The provider's own names first; a section with no names is left out. */
export function buildServiceNameSections(items: ServiceCatalogItem[]): ServiceNameSection[] {
  const active = items.filter((item) => item.isActive);
  const sections: ServiceNameSection[] = [
    { key: "own", roots: buildTree(active.filter((item) => !item.isGeneral)) },
    { key: "general", roots: buildTree(active.filter((item) => item.isGeneral)) },
  ];
  return sections.filter((section) => section.roots.length > 0);
}

export function flattenNames(nodes: ServiceNameNode[]): ServiceNameNode[] {
  return nodes.flatMap((node) => [node, ...flattenNames(node.children)]);
}

/** Every typed word must appear in the name, whatever the order, case or hamza. */
export function searchNames(nodes: ServiceNameNode[], query: string): ServiceNameNode[] {
  const words = foldText(query).split(" ").filter(Boolean);
  return flattenNames(nodes).filter(({ item }) => {
    const name = foldText(item.name);
    return words.every((word) => name.includes(word));
  });
}
