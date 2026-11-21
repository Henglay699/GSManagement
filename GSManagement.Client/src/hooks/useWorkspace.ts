import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { rememberWorkspace, workspaceForPath, workspacesFor } from "../lib/workspaces";
import type { Permission } from "../lib/permissions";

/** The workspaces the signed-in person can open, and the one the current page is in. */
export function useWorkspace() {
  const { hasPermission } = useAuth();
  const { pathname } = useLocation();
  const can = hasPermission as (p: Permission) => boolean;
  const available = useMemo(() => workspacesFor(can), [can]);
  const active = workspaceForPath(pathname, available);
  useEffect(() => rememberWorkspace(active.key), [active.key]);
  return { available, active, can };
}
