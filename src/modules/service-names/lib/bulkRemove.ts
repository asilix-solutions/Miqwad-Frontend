/**
 * Rules for deleting several names at once. The backend deletes one name per
 * request and refuses a name that a provider offers or that still has branches,
 * so branches go before the name above them.
 */
import type { NameNode, NameTree } from "./nameTree";

/** `mixed`: not picked itself, but something under it is. */
export type PickState = boolean | "mixed";

export type KeptReason = "used" | "branches" | "hiddenBranches";

export interface RemovalPlan {
  /** Deepest first. */
  removable: NameNode[];
  kept: { node: NameNode; reason: KeptReason }[];
}

export interface RemovalOutcome {
  removedIds: number[];
  failed: { node: NameNode; error: unknown }[];
  /** Not tried, because a branch under them failed. */
  skipped: NameNode[];
}

/** What the details of a branch say; the list only says «in use», which its branches cause. */
export interface BranchUsage {
  offersCount: number;
  /** Includes inactive branches, which the tree does not show. */
  childrenCount: number;
}

const PARALLEL_REQUESTS = 4;

export function withDescendants(node: NameNode): NameNode[] {
  return [node, ...node.children.flatMap(withDescendants)];
}

export function pickStateOf(node: NameNode, picked: ReadonlySet<number>): PickState {
  if (picked.has(node.service.id)) return true;
  return withDescendants(node).some(({ service }) => picked.has(service.id)) ? "mixed" : false;
}

/**
 * Picking a name picks everything under it, because it cannot be deleted without
 * them. Unpicking one therefore also unpicks the names above it.
 */
export function togglePick(node: NameNode, picked: ReadonlySet<number>): Set<number> {
  const next = new Set(picked);
  const branch = withDescendants(node).map(({ service }) => service.id);
  if (!picked.has(node.service.id)) {
    branch.forEach((id) => next.add(id));
    return next;
  }
  branch.forEach((id) => next.delete(id));
  for (let above = node.parent; above; above = above.parent) next.delete(above.service.id);
  return next;
}

function pickedNodes(tree: NameTree, ids: Iterable<number>): NameNode[] {
  return [...ids]
    .flatMap((id) => tree.byId.get(id) ?? [])
    .sort((first, second) => second.depth - first.depth);
}

/** Picked branches that could go, as far as the list tells; their details decide. */
export function branchesToCheck(tree: NameTree, ids: Iterable<number>): NameNode[] {
  const picked = new Set(ids);
  return pickedNodes(tree, picked).filter(
    (node) =>
      node.children.length > 0 &&
      withDescendants(node).every(
        ({ service, children }) =>
          picked.has(service.id) && (children.length > 0 || !service.isInUse),
      ),
  );
}

export function planRemoval(
  tree: NameTree,
  ids: Iterable<number>,
  usage: ReadonlyMap<number, BranchUsage>,
): RemovalPlan {
  const plan: RemovalPlan = { removable: [], kept: [] };
  const going = new Set<NameNode>();
  const reasonToKeep = (node: NameNode): KeptReason | null => {
    if (node.children.length === 0) return node.service.isInUse ? "used" : null;
    if (!node.children.every((child) => going.has(child))) return "branches";
    const details = usage.get(node.service.id);
    if (!details || details.offersCount > 0) return "used";
    return details.childrenCount > node.children.length ? "hiddenBranches" : null;
  };
  for (const node of pickedNodes(tree, ids)) {
    const reason = reasonToKeep(node);
    if (reason) {
      plan.kept.push({ node, reason });
    } else {
      going.add(node);
      plan.removable.push(node);
    }
  }
  return plan;
}

/** Runs a few requests at a time and keeps the order of the results. */
export async function mapInParallel<Item, Result>(
  items: Item[],
  run: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));
  return results;
}

/**
 * One failure stops neither the others nor the report. A name whose branch
 * failed is not tried: the backend would refuse it, and the branch says why.
 */
export async function removeDeepestFirst(
  nodes: NameNode[],
  remove: (id: number) => Promise<void>,
  onProgress: (done: number) => void,
): Promise<RemovalOutcome> {
  const outcome: RemovalOutcome = { removedIds: [], failed: [], skipped: [] };
  const stuck = new Set<NameNode>();
  let done = 0;
  const depths = [...new Set(nodes.map((node) => node.depth))].sort((a, b) => b - a);
  for (const depth of depths) {
    const level = nodes.filter((node) => node.depth === depth);
    await mapInParallel(level, async (node) => {
      if (node.children.some((child) => stuck.has(child))) {
        stuck.add(node);
        outcome.skipped.push(node);
      } else {
        try {
          await remove(node.service.id);
          outcome.removedIds.push(node.service.id);
        } catch (error) {
          stuck.add(node);
          outcome.failed.push({ node, error });
        }
      }
      onProgress(++done);
    });
  }
  return outcome;
}
