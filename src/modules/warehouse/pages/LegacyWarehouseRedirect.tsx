import { Navigate, useLocation } from "react-router-dom";

/** `/admin/warehouse` was renamed to `/admin/inventory`; old links keep their filters. */
export function LegacyWarehouseRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/admin/inventory", search, hash }} replace />;
}
