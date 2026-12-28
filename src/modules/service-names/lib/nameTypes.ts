/** The provider types that own a tree of names, plus General (shown to all of them). */
import { Globe, Recycle, Store, Wrench, type LucideIcon } from "lucide-react";
import {
  SERVICE_TYPE_DEALER,
  SERVICE_TYPE_GENERAL,
  SERVICE_TYPE_SALVAGE,
  SERVICE_TYPE_WORKSHOP,
} from "@modules/services/service.types";

/** Types a new name can be added to. General names are only edited here. */
export const ADDABLE_TYPES = ["dealer", "workshop", "salvage"] as const;

export type AddableType = (typeof ADDABLE_TYPES)[number];
export type NameType = AddableType | "general";

export const NAME_TYPES: readonly NameType[] = [...ADDABLE_TYPES, "general"];

export const NAME_TYPE_CODE: Record<NameType, number> = {
  dealer: SERVICE_TYPE_DEALER,
  workshop: SERVICE_TYPE_WORKSHOP,
  salvage: SERVICE_TYPE_SALVAGE,
  general: SERVICE_TYPE_GENERAL,
};

export const NAME_TYPE_ICON: Record<NameType, LucideIcon> = {
  dealer: Store,
  workshop: Wrench,
  salvage: Recycle,
  general: Globe,
};

export function isAddable(type: NameType): type is AddableType {
  return type !== "general";
}
