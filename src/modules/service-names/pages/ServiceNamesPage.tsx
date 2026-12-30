/**
 * Admin «إدارة المسميات» (`/admin/names`). Names are catalogue services; each
 * provider type has its own tree of them. Desktop shows the tree beside the
 * selected name, small screens show one at a time.
 */
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Info,
  ListChecks,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsDesktop } from "../hooks/useIsDesktop";
import { PERMISSIONS } from "@shared/auth/permissions";
import { usePermissions } from "@shared/auth/usePermissions";
import { useToast } from "@shared/components/ui/toastContext";
import { cn } from "@shared/lib/utils";
import { AddNamesDialog } from "../components/AddNamesDialog";
import { EditNameDialog } from "../components/EditNameDialog";
import { MoveNotice } from "../components/MoveNotice";
import { NameDetails } from "../components/NameDetails";
import { PAGE_HEADING_ID } from "../components/NameDialogShell";
import { NameSearchResults } from "../components/NameSearchResults";
import { NameTree } from "../components/NameTree";
import type { RowMark } from "../components/NameTreeRow";
import { NameTypeTabs } from "../components/NameTypeTabs";
import { NameUsersDialog } from "../components/NameUsers";
import { PickBar } from "../components/PickBar";
import { RemoveNameDialog } from "../components/RemoveNameDialog";
import { RemoveNamesDialog } from "../components/RemoveNamesDialog";
import {
  useNameDetailsQuery,
  useNamesQuery,
  useUpdateNameMutation,
} from "../hooks/useServiceNames";
import { togglePick, withDescendants } from "../lib/bulkRemove";
import { resolveNameError } from "../lib/nameForm";
import {
  ancestorsOf,
  branchIds,
  buildNameTree,
  rowId,
  searchTree,
  type NameNode,
  type NameTree as Tree,
} from "../lib/nameTree";
import { isAddable, NAME_TYPE_CODE, NAME_TYPE_ICON, type NameType } from "../lib/nameTypes";

type DialogState =
  | { kind: "add"; parentId: number | null }
  | { kind: "edit"; id: number; moving: boolean }
  | { kind: "remove"; id: number }
  | { kind: "removeMany"; ids: number[] }
  | { kind: "users"; id: number };

interface Moved {
  id: number;
  name: string;
  /** Where it was, for undo. */
  from: number | null;
  /** Null: it became a main name. */
  toName: string | null;
}

const NO_IDS: ReadonlySet<number> = new Set();

/** Loads the providers on its own, so the dialog also works from the delete explanation. */
function UsersDialog({
  node,
  type,
  onClose,
}: {
  node: NameNode;
  type: NameType;
  onClose: () => void;
}) {
  const details = useNameDetailsQuery(node.service.id);
  return (
    <NameUsersDialog
      name={node.service.name}
      type={type}
      users={details.data?.users ?? []}
      onClose={onClose}
    />
  );
}

export function ServiceNamesPage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { can } = usePermissions();
  const canCreate = can(PERMISSIONS.services.create);
  const canEdit = can(PERMISSIONS.services.edit);
  const canRemove = can(PERMISSIONS.services.delete);
  const isDesktop = useIsDesktop();

  const names = useNamesQuery();
  const move = useUpdateNameMutation();
  const [type, setType] = useState<NameType>("dealer");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [chosenId, setChosenId] = useState<number | null>(null);
  /** Null until a branch is opened or closed by hand: then the first one is open. */
  const [opened, setOpened] = useState<ReadonlySet<number> | null>(null);
  const [marked, setMarked] = useState<{ ids: readonly number[]; mark: RowMark } | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  /** The names ticked for deletion; null when not picking. */
  const [picks, setPicks] = useState<ReadonlySet<number> | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);

  const trees = useMemo((): Record<NameType, Tree> => {
    const treeOf = (key: NameType) => buildNameTree(names.data ?? [], NAME_TYPE_CODE[key]);
    return {
      dealer: treeOf("dealer"),
      workshop: treeOf("workshop"),
      salvage: treeOf("salvage"),
      general: treeOf("general"),
    };
  }, [names.data]);
  const tree = trees[type];
  const isEmpty = tree.roots.length === 0;
  const canAdd = canCreate && isAddable(type);

  const firstId = tree.roots[0]?.service.id;
  const expanded = useMemo(
    () => opened ?? (firstId === undefined ? NO_IDS : new Set([firstId])),
    [opened, firstId],
  );
  // Desktop always has a name beside the tree; on a phone the tree comes first.
  const chosen = chosenId === null ? undefined : tree.byId.get(chosenId);
  const selected = chosen ?? (isDesktop ? tree.roots[0] : undefined);
  const selectedId = selected?.service.id ?? null;
  const dialogNode = dialog && "id" in dialog ? tree.byId.get(dialog.id) : undefined;

  const searching = deferredQuery.trim() !== "";
  const results = useMemo(
    () => (searching ? searchTree(tree, deferredQuery) : []),
    [tree, searching, deferredQuery],
  );

  const picking = picks !== null;
  // Only what the tree still holds: a refetch may have dropped a name.
  const picked = useMemo(
    () => picks && new Set([...picks].filter((id) => tree.byId.has(id))),
    [picks, tree],
  );
  const listed = searching ? results : [...tree.byId.values()];
  const listedPicks = listed.filter(({ service }) => picked?.has(service.id)).length;
  const allPicked =
    listedPicks > 0 && listedPicks === listed.length ? true : listedPicks > 0 ? "mixed" : false;
  const pick = (id: number) => {
    const node = tree.byId.get(id);
    if (node && picked) setPicks(togglePick(node, picked));
  };
  const pickAll = () => {
    if (!picked) return;
    if (allPicked === true) {
      setPicks(
        listed.reduce(
          (left, node) => (left.has(node.service.id) ? togglePick(node, left) : left),
          picked,
        ),
      );
    } else {
      const added = listed.flatMap(withDescendants).map(({ service }) => service.id);
      setPicks(new Set([...picked, ...added]));
    }
  };
  const startPicking = () => {
    setMoved(null);
    setMarked(null);
    // On a phone the picking happens in the tree, not in the details.
    if (!isDesktop) setChosenId(null);
    setPicks(NO_IDS);
  };

  const setOpen = useCallback(
    (id: number, open: boolean) => {
      const next = new Set(expanded);
      if (open) next.add(id);
      else next.delete(id);
      setOpened(next);
    },
    [expanded],
  );
  /** Opens every branch above the name, and the name itself. */
  const reveal = (ids: (number | null)[], base: ReadonlySet<number> = expanded) => {
    const next = new Set(base);
    for (const id of ids) {
      const node = id === null ? undefined : tree.byId.get(id);
      if (node) [...ancestorsOf(node), node].forEach(({ service }) => next.add(service.id));
    }
    setOpened(next);
  };
  /** What was clicked is gone once the view changes; the row takes the focus instead. */
  const focusRow = (id: number) =>
    requestAnimationFrame(() => document.getElementById(rowId(id))?.focus());
  const open = (id: number) => {
    setQuery("");
    setChosenId(id);
    reveal([id]);
    focusRow(id);
  };

  const changeType = (next: NameType) => {
    setType(next);
    setQuery("");
    setChosenId(null);
    setOpened(null);
    setMarked(null);
    setMoved(null);
    if (picking) setPicks(NO_IDS);
  };

  const moveName = async (node: NameNode, parent: NameNode | null) => {
    if (move.isPending) return;
    const { id, name } = node.service;
    setMoved(null);
    setMarked({ ids: [id], mark: "moving" });
    try {
      await move.mutateAsync({ id, changes: { parentServiceId: parent?.service.id ?? null } });
      setMarked({ ids: [id], mark: "moved" });
      setChosenId(id);
      reveal([parent?.service.id ?? null]);
      setMoved({
        id,
        name,
        from: node.service.parentServiceId,
        toName: parent?.service.name ?? null,
      });
    } catch (failure) {
      setMarked(null);
      const { messages, fallbackKey } = resolveNameError(failure);
      toast.error(t("serviceNames.move.failed"), messages[0] ?? t(fallbackKey));
    }
  };

  const undoMove = async () => {
    if (!moved) return;
    try {
      await move.mutateAsync({ id: moved.id, changes: { parentServiceId: moved.from } });
      setMarked({ ids: [moved.id], mark: "moved" });
      reveal([moved.from]);
      setMoved(null);
      toast.success(t("serviceNames.move.undone", { name: moved.name }));
    } catch (failure) {
      const { messages, fallbackKey } = resolveNameError(failure);
      toast.error(t("serviceNames.move.undoFailed"), messages[0] ?? t(fallbackKey));
    }
  };
  const closeMoved = useCallback(() => setMoved(null), []);

  const openDialog = (next: DialogState) => {
    // Undo belongs to the move just made, not to whatever this dialog changes next.
    setMoved(null);
    setDialog(next);
  };
  const closeDialog = () => setDialog(null);
  const BackArrow = i18n.dir() === "rtl" ? ArrowRight : ArrowLeft;
  const TypeIcon = NAME_TYPE_ICON[type];
  const panel = cn(
    type === "general" ? "lg:h-[calc(100dvh-20.5rem)]" : "lg:h-[calc(100dvh-16.5rem)]",
    "flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-[var(--shadow-1)] lg:min-h-[440px]",
  );

  const toolbar = (
    <div className="flex items-center gap-2 p-3">
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t(isDesktop ? "serviceNames.tree.search" : "serviceNames.tree.searchShort")}
          aria-label={t("serviceNames.tree.search")}
          className="h-10 w-full rounded-[var(--radius-sm)] border border-transparent bg-[var(--color-app-bg)] ps-10 pe-3 text-sm outline-none focus-visible:border-[var(--color-brand-orange)] [&::-webkit-search-cancel-button]:appearance-none"
        />
      </div>
      {searching ? (
        <Button type="button" size="sm" variant="ghost" onClick={() => setQuery("")}>
          {t("serviceNames.tree.clearSearch")}
        </Button>
      ) : (
        <div className="flex w-[122px] shrink-0 flex-col gap-1.5">
          <Button
            type="button"
            variant="outline"
            className="h-8.5 justify-between rounded-[var(--radius-sm)] px-3 font-bold"
            onClick={() => setOpened(new Set(branchIds(tree)))}
          >
            <ChevronsUpDown aria-hidden />
            {t("serviceNames.tree.expandAll")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8.5 justify-between rounded-[var(--radius-sm)] px-3 font-bold"
            onClick={() => setOpened(new Set())}
          >
            <ChevronsDownUp aria-hidden />
            {t("serviceNames.tree.collapseAll")}
          </Button>
        </div>
      )}
    </div>
  );

  const showTree = isDesktop || picking || !selected;

  return (
    <div dir={i18n.dir()} className="min-w-0">
      {/* Frozen while a move is saved: a second write to the same name would race it. */}
      <div inert={move.isPending} className="space-y-4">
        <header className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <h1
              id={PAGE_HEADING_ID}
              tabIndex={-1}
              className="text-2xl font-bold text-[var(--color-ink-body)] outline-none"
            >
              {t("serviceNames.title")}
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{t("serviceNames.subtitle")}</p>
          </div>
          {canRemove && (picking || !isEmpty) && (
            <Button
              type="button"
              variant="outline"
              onClick={() => (picking ? setPicks(null) : startPicking())}
            >
              {picking ? <X aria-hidden /> : <ListChecks aria-hidden />}
              {t(picking ? "serviceNames.pick.stop" : "serviceNames.pick.start")}
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              disabled={!names.data || picking}
              onClick={() => openDialog({ kind: "add", parentId: null })}
            >
              <Plus aria-hidden />
              {t("serviceNames.add")}
            </Button>
          )}
        </header>

        <NameTypeTabs
          value={type}
          counts={
            names.data && {
              dealer: trees.dealer.byId.size,
              workshop: trees.workshop.byId.size,
              salvage: trees.salvage.byId.size,
              general: trees.general.byId.size,
            }
          }
          onChange={changeType}
        />

        {type === "general" && !isEmpty && (
          <p className="flex items-center gap-2.5 rounded-[var(--radius-sm)] bg-[var(--color-navy-50)] px-4 py-3 text-sm text-[var(--color-brand-blue)]">
            <Info aria-hidden className="size-4.5 shrink-0" />
            {t("serviceNames.general.note")}
          </p>
        )}

        {names.isPending ? (
          <div className={cn(panel, "gap-3 p-4")} aria-busy="true">
            {Array.from({ length: 9 }, (_, index) => (
              <Skeleton
                key={index}
                className="h-11 shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-app-bg)]"
              />
            ))}
          </div>
        ) : names.isError && !names.data ? (
          <div role="alert" className={cn(panel, "items-center justify-center gap-4 p-10")}>
            <p className="text-sm font-semibold text-[var(--color-danger-600)]">
              {t("serviceNames.loadError")}
            </p>
            <Button type="button" variant="outline" onClick={() => void names.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : isEmpty ? (
          <div className={cn(panel, "items-center justify-center gap-2 px-6 py-16 text-center")}>
            <span className="mb-2 flex size-16 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-navy-50)] text-[var(--color-brand-blue)]">
              <TypeIcon aria-hidden className="size-7" />
            </span>
            <p className="font-bold">
              {isAddable(type)
                ? t("serviceNames.empty.title", { type: t(`serviceNames.types.${type}`) })
                : t("serviceNames.empty.generalTitle")}
            </p>
            {canAdd && (
              <>
                <p className="text-sm text-[var(--color-muted)]">{t("serviceNames.empty.hint")}</p>
                <Button
                  type="button"
                  className="mt-3"
                  onClick={() => openDialog({ kind: "add", parentId: null })}
                >
                  <Plus aria-hidden />
                  {t("serviceNames.empty.add")}
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-4",
              !searching &&
                !picking &&
                "lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_minmax(0,430px)]",
            )}
          >
            {(showTree || searching) && (
              <section className={panel}>
                {toolbar}
                {picked && (
                  <PickBar
                    count={picked.size}
                    all={allPicked}
                    disabled={listed.length === 0}
                    onToggleAll={pickAll}
                    onRemove={() => openDialog({ kind: "removeMany", ids: [...picked] })}
                  />
                )}
                {searching ? (
                  <NameSearchResults
                    results={results}
                    query={deferredQuery.trim()}
                    typeLabel={t(`serviceNames.types.${type}`)}
                    picked={picked}
                    onOpen={picking ? pick : open}
                  />
                ) : (
                  <NameTree
                    tree={tree}
                    label={t("serviceNames.tree.label", { type: t(`serviceNames.types.${type}`) })}
                    expanded={expanded}
                    selectedId={picking ? null : selectedId}
                    marked={marked}
                    picked={picked}
                    canAdd={canAdd && !picking}
                    canDrag={canEdit && isDesktop && !picking}
                    onSelect={picking ? pick : setChosenId}
                    onExpand={setOpen}
                    onAddUnder={(parentId) => openDialog({ kind: "add", parentId })}
                    onMove={(node, parent) => void moveName(node, parent)}
                  />
                )}
              </section>
            )}
            {selected && !searching && !picking && (
              <section aria-label={t("serviceNames.details.label")} className={panel}>
                {!isDesktop && (
                  <button
                    type="button"
                    onClick={() => {
                      setChosenId(null);
                      focusRow(selected.service.id);
                    }}
                    className="flex min-h-12 w-full cursor-pointer items-center gap-2 border-b border-[var(--color-divider)] px-5 text-sm font-bold"
                  >
                    <BackArrow aria-hidden className="size-4" />
                    {t("serviceNames.details.back")}
                  </button>
                )}
                <NameDetails
                  key={selected.service.id}
                  node={selected}
                  type={type}
                  takesFocus={!isDesktop}
                  canAdd={canAdd}
                  canEdit={canEdit}
                  canRemove={canRemove}
                  onSelect={open}
                  onEdit={() =>
                    openDialog({ kind: "edit", id: selected.service.id, moving: false })
                  }
                  onMove={() => openDialog({ kind: "edit", id: selected.service.id, moving: true })}
                  onRemove={() => openDialog({ kind: "remove", id: selected.service.id })}
                  onAddUnder={() => openDialog({ kind: "add", parentId: selected.service.id })}
                  onShowUsers={() => openDialog({ kind: "users", id: selected.service.id })}
                />
              </section>
            )}
          </div>
        )}
      </div>

      {dialog?.kind === "add" && (
        <AddNamesDialog
          type={isAddable(type) ? type : "dealer"}
          parentId={dialog.parentId}
          services={names.data ?? []}
          trees={trees}
          onClose={closeDialog}
          onAdded={(addedType, parentId, ids) => {
            const parent = parentId === null ? undefined : trees[addedType].byId.get(parentId);
            const above = parent ? [...ancestorsOf(parent), parent] : [];
            const base = addedType === type ? expanded : NO_IDS;
            setType(addedType);
            setQuery("");
            setOpened(new Set([...base, ...above.map((node) => node.service.id)]));
            if (isDesktop) setChosenId(ids[0] ?? null);
            else setChosenId(parentId);
            setMarked({ ids, mark: "added" });
          }}
        />
      )}
      {dialog?.kind === "edit" && dialogNode && (
        <EditNameDialog
          node={dialogNode}
          type={type}
          tree={tree}
          services={names.data ?? []}
          moving={dialog.moving}
          onClose={closeDialog}
          onMoved={(id, parentId) => {
            setMarked({ ids: [id], mark: "moved" });
            setChosenId(id);
            reveal([parentId]);
          }}
        />
      )}
      {dialog?.kind === "remove" && dialogNode && (
        <RemoveNameDialog
          node={dialogNode}
          onClose={closeDialog}
          onShowChildren={() => {
            open(dialogNode.service.id);
            closeDialog();
          }}
          onShowUsers={() => openDialog({ kind: "users", id: dialogNode.service.id })}
          onRemoved={() => {
            setChosenId(isDesktop ? (dialogNode.parent?.service.id ?? null) : null);
            closeDialog();
          }}
        />
      )}
      {dialog?.kind === "removeMany" && (
        <RemoveNamesDialog
          ids={dialog.ids}
          type={type}
          onClose={closeDialog}
          onRemoved={() => {
            setPicks(null);
            closeDialog();
          }}
        />
      )}
      {dialog?.kind === "users" && dialogNode && (
        <UsersDialog node={dialogNode} type={type} onClose={closeDialog} />
      )}
      {moved && (
        <MoveNotice
          text={
            moved.toName === null
              ? t("serviceNames.move.doneRoot", { name: moved.name })
              : t("serviceNames.move.done", { name: moved.name, parent: moved.toName })
          }
          undoing={move.isPending}
          onUndo={() => void undoMove()}
          onClose={closeMoved}
        />
      )}
    </div>
  );
}
