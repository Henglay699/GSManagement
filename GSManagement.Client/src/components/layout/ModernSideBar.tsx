import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import logo from "../../assets/logo.png";
import { useAuth } from "../../context/AuthContext";
import { useLeaveNotifications } from "../../context/LeaveNotificationsContext";
import ConfirmDialog from "../ui/ConfirmDialog";
import ProfileMenu from "./ProfileMenu";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import { useWorkspace } from "../../hooks/useWorkspace";
import { Permission } from "../../lib/permissions";
import { isGroup, navFor, type BadgeKey, type NavLink, type WorkspaceKey } from "../../lib/workspaces";
import { fetchMyWorkCount } from "../../services/shipmentService";

interface SidebarItemProps {
  icon: React.ReactNode;
  to: string;
  text: string;
  active?: boolean;
  collapsed: boolean;
  badge?: string;
  onNavigate?: () => void;
}

const SidebarItem = ({
  icon,
  text,
  to,
  active,
  collapsed,
  badge,
  onNavigate,
}: SidebarItemProps) => {
  return (
    <Link to={to} onClick={onNavigate}>
      <div
        className={`relative flex items-center py-2 rounded-xl cursor-pointer transition-all duration-200 group ${
          collapsed ? "justify-center px-0" : "px-3 gap-3"
        } ${
          active
            ? "bg-indigo-600 text-white shadow-md shadow-indigo-200 dark:shadow-none"
            : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-zinc-100"
        }`}
      >
        <div className="text-xl flex items-center justify-center shrink-0">
          {icon}
        </div>

        {!collapsed && (
          <span className="font-medium text-sm whitespace-nowrap overflow-hidden transition-all">
            {text}
          </span>
        )}

        {!collapsed && badge && (
          <span
            className={`ml-auto text-xs font-semibold px-2 py-0.5 rounded-full ${
              active ? "bg-white/20 text-white" : "bg-rose-500 text-white"
            }`}
          >
            {badge}
          </span>
        )}

        {collapsed && (
          <div className="absolute left-full rounded-md px-2.5 py-1.5 ml-3 bg-slate-900 dark:bg-zinc-800 text-white text-xs font-medium whitespace-nowrap opacity-0 -translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 z-50 shadow-lg">
            {text}
          </div>
        )}
      </div>
    </Link>
  );
};

interface ModernSideBarProps {
  // Phone drawer open (the top bar's menu button toggles it).
  open?: boolean;
  onNavigate?: () => void;
}

export default function ModernSideBar({
  open = false,
  onNavigate,
}: ModernSideBarProps) {
  const { logout, hasPermission } = useAuth();
  const { available, active, can } = useWorkspace();
  const { pendingCount } = useLeaveNotifications();
  const pendingBadge = pendingCount ? String(pendingCount) : undefined;
  const [collapsed, setCollapsed] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // No need to reset state afterwards: logout always ends the session,
  // and RequireAuth then replaces this whole layout with the login page.
  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
  };
  // Groups the user hasn't toggled stay open while one of their pages is active.
  const [openSubmenus, setOpenSubmenus] = useState<Record<string, boolean>>({});

  const toggleSubmenu = (text: string, currentlyOpen: boolean) => {
    setOpenSubmenus((prev) => ({ ...prev, [text]: !currentlyOpen }));
  };

  const location = useLocation();

  // Jobs waiting on me, refreshed as the user moves around (a stage change elsewhere shows up
  // on the next navigation).
  const canSeeShipments = hasPermission(Permission.ViewShipment);
  const [waiting, setWaiting] = useState<number | null>(null);
  useEffect(() => {
    if (!canSeeShipments) return;
    fetchMyWorkCount().then(setWaiting, () => {});
  }, [canSeeShipments, location.pathname]);

  const badges: Record<BadgeKey, string | undefined> = { waiting: waiting ? String(waiting) : undefined, leave: pendingBadge };
  // What's waiting in each workspace, for the switcher.
  const counts: Partial<Record<WorkspaceKey, number>> = { operations: waiting ?? 0, hr: pendingCount ?? 0 };
  const menu = navFor(active, can);

  // "/users" is active on "/users" and on sub-pages like "/users/5/edit".
  const matches = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  // Only the most specific matching page in the menu is lit, so "/accounting/billing"
  // doesn't also light the workspace's "/accounting" overview.
  const links = menu.flatMap((e) => (isGroup(e) ? e.children : [e]));
  const activePath = links
    .filter((l: NavLink) => (l.exact ? location.pathname === l.path : matches(l.path)))
    .sort((x, y) => y.path.length - x.path.length)[0]?.path;

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-50 h-screen bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-zinc-800 flex flex-col py-4 transition-all duration-300 shrink-0 md:relative md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-16 px-2" : "w-65 px-3"}`}
      >
        {/* 1. Header Section (Fixed at top) */}
        <div
          className={`flex items-center pb-4 border-b border-slate-100 dark:border-zinc-800 shrink-0 ${
            collapsed ? "justify-center flex-col gap-3" : "justify-between"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center bg-white border border-slate-200/80 dark:border-zinc-800 shadow-2xs">
              <img
                src={logo}
                alt="Grateful Solutions"
                className="h-full w-auto max-w-none object-cover object-left"
              />
            </div>

            {!collapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm text-slate-800 dark:text-zinc-100 tracking-tight whitespace-nowrap leading-tight">
                  Grateful Solutions
                </span>
                <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-medium whitespace-nowrap leading-none mt-0.5">
                  Cambodia Co., Ltd
                </span>
              </div>
            )}
          </div>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:block p-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 transition-colors shrink-0"
            aria-label="Toggle Sidebar"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* 2. Workspace switcher */}
        <div className="pt-3 shrink-0">
          <WorkspaceSwitcher available={available} active={active} can={can} counts={counts} collapsed={collapsed} onNavigate={onNavigate} />
        </div>

        {/* 3. The workspace's menu */}
        <nav className="flex-1 overflow-y-auto min-h-0 my-3 space-y-1 pr-1 text-slate-600 dark:text-zinc-400 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-200 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb]:rounded-full">
          {menu.map((item) => {
            if (isGroup(item)) {
              const groupActive = item.children.some((c) => c.path === activePath);
              const groupBadge = item.children.map((c) => (c.badge ? badges[c.badge] : undefined)).find(Boolean);
              const isOpen = openSubmenus[item.text] ?? true;
              return (
                <div key={item.text} className="space-y-1">
                  <button
                    onClick={() => {
                      if (collapsed) setCollapsed(false);
                      toggleSubmenu(item.text, isOpen);
                    }}
                    className={`relative w-full flex items-center py-2 rounded-xl cursor-pointer transition-all duration-200 group ${
                      collapsed ? "justify-center px-0" : "px-3 gap-3"
                    } ${
                      groupActive
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold"
                        : "text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    <div className="relative text-xl flex items-center justify-center shrink-0">
                      {item.icon}
                      {collapsed && groupBadge && (
                        <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-4 text-center">
                          {groupBadge}
                        </span>
                      )}
                    </div>

                    {!collapsed && (
                      <>
                        <span className="font-medium text-sm whitespace-nowrap overflow-hidden">
                          {item.text}
                        </span>
                        {/* When open, the child item shows the count instead. */}
                        {groupBadge && !isOpen && (
                          <span className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                            {groupBadge}
                          </span>
                        )}
                        <ChevronDown
                          size={16}
                          className={`${groupBadge && !isOpen ? "" : "ml-auto"} transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </>
                    )}

                    {collapsed && (
                      <div className="absolute left-full rounded-md px-2.5 py-1.5 ml-3 bg-slate-900 dark:bg-zinc-800 text-white text-xs font-medium whitespace-nowrap opacity-0 -translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 z-50 shadow-lg">
                        {item.text}
                      </div>
                    )}
                  </button>

                  {!collapsed && isOpen && (
                    <div className="pl-6 space-y-1 border-l-2 border-slate-100 dark:border-zinc-800 ml-4">
                      {item.children.map((child) => (
                        <SidebarItem
                          key={child.path}
                          icon={child.icon}
                          text={child.text}
                          to={child.path}
                          active={child.path === activePath}
                          badge={child.badge ? badges[child.badge] : undefined}
                          collapsed={false}
                          onNavigate={onNavigate}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <SidebarItem
                key={item.text}
                icon={item.icon}
                text={item.text}
                to={item.path}
                badge={item.badge ? badges[item.badge] : undefined}
                active={item.path === activePath}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            );
          })}
        </nav>

        {/* 4. Footer Section (Fixed at bottom) */}
        <div className="border-t border-slate-100 dark:border-zinc-800 pt-3 shrink-0">
          {/* User Profile Info: opens the profile popup (my attendance, profile, log out) */}
          <ProfileMenu
            collapsed={collapsed}
            onLogout={() => setShowLogoutConfirm(true)}
          />
        </div>
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 md:hidden"
          onClick={onNavigate}
          aria-hidden="true"
        />
      )}

      {/* Outside the <aside>: its slide-in transform would otherwise trap this
          full-screen dialog inside the sidebar. */}
      {showLogoutConfirm && (
        <ConfirmDialog
          title="Log out"
          message="Are you sure you want to log out?"
          confirmLabel="Log out"
          busyLabel="Logging out..."
          busy={loggingOut}
          onConfirm={handleLogout}
          onCancel={() => setShowLogoutConfirm(false)}
        />
      )}
    </>
  );
}
