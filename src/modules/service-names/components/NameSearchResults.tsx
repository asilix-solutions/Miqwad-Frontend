/** Search results as a flat list, each with its place, so two similar names are told apart. */
import { useTranslation } from "react-i18next";
import { ChevronRight, Folder, Tag } from "lucide-react";
import { pickStateOf } from "../lib/bulkRemove";
import { ancestorsOf, type NameNode } from "../lib/nameTree";
import { NamePath } from "./NamePath";
import { PickBox } from "./PickBox";

interface Props {
  results: NameNode[];
  query: string;
  typeLabel: string;
  /** Set while several names are being picked; `onOpen` then picks. */
  picked: ReadonlySet<number> | null;
  onOpen: (id: number) => void;
}

export function NameSearchResults({ results, query, typeLabel, picked, onOpen }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <p
        role="status"
        className="bg-[var(--color-surface-2)] px-4 py-2.5 text-xs text-[var(--color-muted)]"
      >
        {t("serviceNames.tree.results", { count: results.length })}
      </p>
      {results.length === 0 ? (
        <p className="px-6 py-14 text-center text-sm font-semibold">
          {t("serviceNames.tree.noResults", { query })}
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {results.map((node) => {
            const Icon = node.children.length > 0 ? Folder : Tag;
            const pick = picked && pickStateOf(node, picked);
            const path = ancestorsOf(node).map(({ service }) => service.name);
            return (
              <li
                key={node.service.id}
                className="border-b border-[var(--color-divider)] last:border-b-0"
              >
                <button
                  type="button"
                  {...(pick !== null && { role: "checkbox", "aria-checked": pick })}
                  onClick={() => onOpen(node.service.id)}
                  className="flex min-h-15 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-start hover:bg-[var(--color-surface-2)]"
                >
                  {pick !== null && <PickBox state={pick} />}
                  <Icon aria-hidden className="size-4.5 shrink-0 text-[var(--color-muted)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold break-words">
                      <bdi>{node.service.name}</bdi>
                    </span>
                    <NamePath steps={[typeLabel, ...path]} className="mt-0.5 text-xs" />
                  </span>
                  {node.children.length > 0 && (
                    <span className="shrink-0 text-xs text-[var(--color-muted)]">
                      {t("serviceNames.tree.children", { count: node.children.length })}
                    </span>
                  )}
                  {pick === null && (
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-[var(--color-muted-2)] rtl:rotate-180"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
