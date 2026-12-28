/**
 * «يندرج تحت»: the same tree in a small panel, with branches that open and
 * close. The panel opens in place rather than floating, so it scrolls with the
 * dialog on a small screen. The dialog owns `open` because Esc closes the panel first.
 */
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, Folder, Minus, Search, Tag } from "lucide-react";
import { cn } from "@shared/lib/utils";
import {
  ancestorsOf,
  isWithin,
  searchTree,
  visibleNodes,
  type NameNode,
  type NameTree,
} from "../lib/nameTree";
import { NamePath } from "./NamePath";

interface Props {
  tree: NameTree;
  value: number | null;
  onChange: (id: number | null) => void;
  /** The name being edited: neither it nor anything under it can be its parent. */
  exclude?: NameNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  labelledBy: string;
}

export function ParentPicker({
  tree,
  value,
  onChange,
  exclude,
  open,
  onOpenChange,
  disabled,
  labelledBy,
}: Props) {
  const { t } = useTranslation();
  const panelId = useId();
  const [query, setQuery] = useState("");
  const chosen = value === null ? undefined : tree.byId.get(value);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(
    () => new Set(chosen && ancestorsOf(chosen).map((node) => node.service.id)),
  );
  const searching = query.trim() !== "";

  const options = useMemo(
    () =>
      (searching ? searchTree(tree, query) : visibleNodes(tree.roots, expanded)).filter(
        (node) => !exclude || !isWithin(node, exclude),
      ),
    [tree, query, searching, expanded, exclude],
  );

  const choose = (id: number | null) => {
    onChange(id);
    setQuery("");
    onOpenChange(false);
  };
  const toggle = (id: number) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const optionClass = (selected: boolean) =>
    cn(
      "flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-2 py-1.5 text-start text-sm",
      selected
        ? "bg-[var(--color-brand-100)]/40 font-bold text-[var(--color-brand-700)]"
        : "hover:bg-[var(--color-surface-2)]",
    );

  return (
    <div>
      <button
        type="button"
        id={`${labelledBy}-button`}
        disabled={disabled}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-labelledby={`${labelledBy} ${labelledBy}-button`}
        onClick={() => onOpenChange(!open)}
        className={cn(
          "focus-visible:ring-ring/50 flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border bg-[var(--color-surface)] px-4 py-2 text-start text-sm outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50",
          open ? "border-[var(--color-brand-orange)]" : "border-input",
        )}
      >
        {chosen ? (
          <>
            <Folder aria-hidden className="size-4.5 shrink-0 text-[var(--color-muted)]" />
            <NamePath
              steps={[...ancestorsOf(chosen), chosen].map((node) => node.service.name)}
              className="flex-1"
            />
          </>
        ) : (
          <>
            <Minus aria-hidden className="size-4.5 shrink-0 text-[var(--color-muted)]" />
            <span className="flex-1 text-[var(--color-ink-secondary)]">
              {t(value === null ? "serviceNames.picker.none" : "serviceNames.picker.hidden")}
            </span>
          </>
        )}
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="mt-1.5 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-2)]"
        >
          <div className="relative mb-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
            />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // Enter would submit the form around the picker.
              onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
              placeholder={t("serviceNames.picker.search")}
              aria-label={t("serviceNames.picker.search")}
              className="h-10 w-full rounded-[var(--radius-sm)] border border-transparent bg-[var(--color-app-bg)] ps-10 pe-3 text-sm outline-none focus-visible:border-[var(--color-brand-orange)]"
            />
          </div>
          <ul className="max-h-64 overflow-y-auto">
            {!searching && (
              <li className="flex items-center">
                <span aria-hidden className="w-7 shrink-0" />
                <button
                  type="button"
                  aria-pressed={value === null}
                  onClick={() => choose(null)}
                  className={optionClass(value === null)}
                >
                  <Minus aria-hidden className="size-4 shrink-0" />
                  <span className="flex-1">{t("serviceNames.picker.none")}</span>
                  {value === null && <Check aria-hidden className="size-4 shrink-0" />}
                </button>
              </li>
            )}
            {options.map((node) => {
              const { id, name } = node.service;
              const selected = id === value;
              const isBranch = node.children.some((child) => child !== exclude);
              const Icon = node.children.length > 0 ? Folder : Tag;
              return (
                <li key={id} className="flex items-stretch">
                  {!searching &&
                    Array.from({ length: node.depth }, (_, level) => (
                      <span
                        key={level}
                        aria-hidden
                        className="relative w-5 shrink-0 before:absolute before:inset-y-0 before:start-3.5 before:w-px before:bg-[var(--color-divider)]"
                      />
                    ))}
                  {isBranch && !searching ? (
                    <button
                      type="button"
                      aria-expanded={expanded.has(id)}
                      aria-label={t(
                        expanded.has(id)
                          ? "serviceNames.tree.collapse"
                          : "serviceNames.tree.expand",
                        { name },
                      )}
                      onClick={() => toggle(id)}
                      className="flex w-7 shrink-0 cursor-pointer items-center justify-center rounded-[10px] hover:bg-[var(--color-divider)]"
                    >
                      {expanded.has(id) ? (
                        <ChevronDown aria-hidden className="size-4" />
                      ) : (
                        <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
                      )}
                    </button>
                  ) : (
                    <span aria-hidden className="w-7 shrink-0" />
                  )}
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => choose(id)}
                    className={optionClass(selected)}
                  >
                    <Icon aria-hidden className="size-4 shrink-0 text-[var(--color-muted)]" />
                    <span className="min-w-0 flex-1">
                      <bdi className="break-words">{name}</bdi>
                      {searching && node.parent && (
                        <NamePath
                          steps={ancestorsOf(node).map((ancestor) => ancestor.service.name)}
                          className="text-xs font-normal"
                        />
                      )}
                    </span>
                    {selected && <Check aria-hidden className="size-4 shrink-0" />}
                  </button>
                </li>
              );
            })}
            {searching && options.length === 0 && (
              <li className="px-3 py-5 text-center text-sm text-[var(--color-muted)]">
                {t("serviceNames.picker.noResults")}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
