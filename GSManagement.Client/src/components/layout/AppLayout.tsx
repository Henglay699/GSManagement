import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { LeaveNotificationsProvider } from "../../context/LeaveNotificationsContext";
import { useWorkspace } from "../../hooks/useWorkspace";
import { navFor } from "../../lib/workspaces";
import ModernSideBar from "./ModernSideBar";
import TopBar from "./TopBar";
import { crumbsFor, titleFor } from "./nav";

const COLLAPSE_KEY = "gs:sidebar";

function readPref(): string | null {
  try {
    return localStorage.getItem(COLLAPSE_KEY);
  } catch {
    return null;
  }
}
function writePref(value: string) {
  try {
    localStorage.setItem(COLLAPSE_KEY, value);
  } catch {
    /* private mode */
  }
}

/** True when Escape belongs to something else: a text field, or a visible popup. */
function escapeIsTaken(target: EventTarget | null): boolean {
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select"))
  )
    return true;
  const popups = document.querySelectorAll<HTMLElement>(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [aria-haspopup][aria-expanded="true"]',
  );
  return Array.from(popups).some((el) => el.getClientRects().length > 0);
}

// Sidebar + top bar + content area, shared by every page except login (the reference app's shell).
export default function AppLayout() {
  const location = useLocation();
  const { active, can } = useWorkspace();
  const title = titleFor(location.pathname);
  const crumbs = crumbsFor(location.pathname, navFor(active, can));
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.title = `${title} | Grateful Solutions`;
  }, [title]);

  useEffect(() => {
    if (readPref() === "collapsed") document.body.classList.add("sidebar-collapsed");
    return () => document.body.classList.remove("sidebar-collapsed");
  }, []);

  const toggleCollapse = useCallback(() => {
    const collapsed = document.body.classList.toggle("sidebar-collapsed");
    writePref(collapsed ? "collapsed" : "expanded");
  }, []);

  // Escape closes the phone drawer, or else collapses/expands the sidebar, but only when
  // nothing else wants the key (a field being typed in, or an open dialog or menu). Capture
  // phase, so the check runs before those popups close themselves on the same key.
  const mobileOpenRef = useRef(mobileOpen);
  useEffect(() => {
    mobileOpenRef.current = mobileOpen;
  }, [mobileOpen]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat || e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (mobileOpenRef.current) {
        setMobileOpen(false);
        return;
      }
      if (escapeIsTaken(e.target)) return;
      toggleCollapse();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [toggleCollapse]);

  return (
    <LeaveNotificationsProvider>
      <div className="app-shell">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <ModernSideBar
          open={mobileOpen}
          onNavigate={() => setMobileOpen(false)}
          onToggleCollapse={toggleCollapse}
        />
        <div className="main">
          <TopBar crumbs={crumbs} onToggleMenu={() => setMobileOpen((o) => !o)} />
          <main className="content" id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </LeaveNotificationsProvider>
  );
}
