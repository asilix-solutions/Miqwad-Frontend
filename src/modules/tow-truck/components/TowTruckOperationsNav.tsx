/** Single service navigation, hosted by the existing contextual AdminSidebar/Sheet. */
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutGrid } from "lucide-react";
import { type TowTruckWorkspace, buildWorkspaceNavigationUrl } from "../lib/towTruckWorkspace";
import { TowTruckServiceIcon } from "./TowTruckServiceIcon";

const WORKSPACE_ITEMS: readonly { workspace: TowTruckWorkspace; titleKey: string }[] = [
  { workspace: "all", titleKey: "towTruck.qAllRequests" },
  { workspace: "intracity", titleKey: "towTruck.navIntraCityBadge" },
  { workspace: "intercity", titleKey: "towTruck.navInterCityBadge" },
];

interface Props {
  activeWorkspace?: TowTruckWorkspace;
  /** Current queue query string; its filters are carried to the other workspaces. */
  queueSearch?: string;
  onNavigate?: () => void;
}

export function TowTruckOperationsNav({ activeWorkspace, queueSearch, onNavigate }: Props) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("towTruck.operationsNavLabel")} className="admin-service-navigation">
      {WORKSPACE_ITEMS.map(({ workspace, titleKey }) => (
        <NavLink
          key={workspace}
          to={buildWorkspaceNavigationUrl(workspace, queueSearch)}
          end
          onClick={onNavigate}
          className="admin-service-link admin-context-link"
          aria-current={activeWorkspace === workspace ? "page" : undefined}
        >
          {workspace === "all" ? (
            <LayoutGrid size={20} aria-hidden="true" />
          ) : (
            <TowTruckServiceIcon service={workspace} className="admin-service-pin" />
          )}
          <span>{t(titleKey)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
