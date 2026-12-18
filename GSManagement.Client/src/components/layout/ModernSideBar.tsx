import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, PanelLeftClose } from "lucide-react";

import logo from "../../assets/logo.png";
import { useAuth } from "../../context/AuthContext";
import { useLeaveNotifications } from "../../context/LeaveNotificationsContext";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import { useWorkspace } from "../../hooks/useWorkspace";
import { Permission } from "../../lib/permissions";
import { isGroup, navFor, type BadgeKey, type NavLink, type WorkspaceKey } from "../../lib/workspaces";
import { fetchMyWorkCount } from "../../services/shipmentService";

interface Props {
  /** Phone drawer open (the top bar's menu button toggles it). */
  open?: boolean;
  onNavigate?: () => void;
  onToggleCollapse: () => void;
}

/**
 * The sidebar, drawn like the reference app's: brand, then this app's workspace switcher,
 * then the workspace's menu under its heading, with dropdown groups for sub-pages.
 */
export default function ModernSideBar({ open = false, onNavigate, onToggleCollapse }: Props) {
  const { hasPermission } = useAuth();
  const { available, active, can } = useWorkspace();
  const { pendingCount } = useLeaveNotifications();
  const { pathname } = useLocation();
  // Groups the user opened or closed; untouched ones are open while you're inside them.
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});

  // Jobs waiting on me, refreshed as the user moves around.
  const canSeeShipments = hasPermission(Permission.ViewShipment);
  const [waiting, setWaiting] = useState<number | null>(null);
  useEffect(() => {
    if (!canSeeShipments) return;
    fetchMyWorkCount().then(setWaiting, () => {});
  }, [canSeeShipments, pathname]);

  const badges: Record<BadgeKey, number> = { waiting: waiting ?? 0, leave: pendingCount ?? 0 };
  const counts: Partial<Record<WorkspaceKey, number>> = { operations: waiting ?? 0, hr: pendingCount ?? 0 };
  const menu = navFor(active, can);

  const matches = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  // Only the most specific matching page is lit, so "/accounting/billing" doesn't also light
  // the workspace's "/accounting" overview.
  const links = menu.flatMap((e) => (isGroup(e) ? e.children : [e]));
  const activePath = links
    .filter((l: NavLink) => (l.exact ? pathname === l.path : matches(l.path)))
    .sort((x, y) => y.path.length - x.path.length)[0]?.path;

  const badgeOf = (l: NavLink) => (l.badge ? badges[l.badge] : 0);

  return (
    <>
      <aside className={`sidebar${open ? " open" : ""}`} id="sidebar" aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark">
            <img src={logo} alt="Grateful Solutions logo" />
            <button
              type="button"
              className="brand-expand-btn"
              onClick={onToggleCollapse}
              aria-label="Open sidebar"
              data-tooltip="Open sidebar"
            >
              <PanelLeftClose />
            </button>
          </div>
          <div className="brand-text">
            <div className="title">Grateful Solutions</div>
            <div className="subtitle">(Cambodia) Co., Ltd.</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar (Esc)"
          >
            <PanelLeftClose />
          </button>
        </div>

        <WorkspaceSwitcher available={available} active={active} can={can} counts={counts} onNavigate={onNavigate} />

        <nav className="menu" id="menu">
          <div className="menu-group">
            <div className="menu-heading">{active.label}</div>
            {menu.map((item) => {
              if (isGroup(item)) {
                const inside = item.children.some((c) => c.path === activePath);
                const isOpen = openMenus[item.text] ?? inside;
                const hidden = item.children.reduce((n, c) => n + badgeOf(c), 0);
                return (
                  <div className={`menu-item-wrap${isOpen ? " open" : ""}`} key={item.text}>
                    <button
                      type="button"
                      className="menu-item"
                      aria-expanded={isOpen}
                      title={item.text}
                      onClick={() => setOpenMenus((m) => ({ ...m, [item.text]: !isOpen }))}
                    >
                      {item.icon}
                      {item.text}
                      {!isOpen && hidden > 0 && <span className="item-badge">{hidden}</span>}
                      <span className="submenu-toggle">
                        <ChevronDown />
                      </span>
                    </button>
                    <div className="submenu">
                      {item.children.map((c) => {
                        const n = badgeOf(c);
                        return (
                          <Link
                            key={c.path}
                            to={c.path}
                            onClick={onNavigate}
                            title={c.text}
                            tabIndex={isOpen ? undefined : -1}
                            className={`submenu-item${c.path === activePath ? " active" : ""}`}
                          >
                            {c.icon}
                            {c.text}
                            {n > 0 && <span className="item-badge">{n}</span>}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              }
              const n = badgeOf(item);
              return (
                <div className="menu-item-wrap" key={item.path}>
                  <Link
                    to={item.path}
                    onClick={onNavigate}
                    title={item.text}
                    className={`menu-item${item.path === activePath ? " active" : ""}`}
                  >
                    {item.icon}
                    {item.text}
                    {n > 0 && <span className="item-badge">{n}</span>}
                  </Link>
                </div>
              );
            })}
          </div>
        </nav>
      </aside>
      <div className="sidebar-scrim" onClick={onNavigate} aria-hidden="true" />
    </>
  );
}
