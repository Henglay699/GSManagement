import { ChevronRight, Menu, Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import NotificationMenu from "./NotificationMenu";
import ProfileMenu from "./ProfileMenu";

interface Props {
  /** Breadcrumb from the workspace menu (group › page › detail); the last is the page itself. */
  crumbs: string[];
  onToggleMenu: () => void;
}

// The top bar, as in the reference app: breadcrumb on the left; theme, notifications
// and the profile menu on the right.
export default function TopBar({ crumbs, onToggleMenu }: Props) {
  const { theme, setTheme } = useTheme();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="menu-toggle"
          onClick={onToggleMenu}
          aria-label="Toggle menu"
          aria-controls="sidebar"
        >
          <Menu />
        </button>
        <h1 className="page-title" id="pageTitle">
          {crumbs.map((c, i) =>
            i < crumbs.length - 1 ? (
              <span key={i} className="page-crumb">
                {c}
                <span className="page-crumb-sep" aria-hidden="true">
                  <ChevronRight />
                </span>
              </span>
            ) : (
              <span key={i}>{c}</span>
            ),
          )}
        </h1>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
          title={theme === "light" ? "Dark theme" : "Light theme"}
        >
          {theme === "light" ? <Moon /> : <Sun />}
        </button>

        <NotificationMenu buttonClass="icon-btn" />

        <ProfileMenu />
      </div>
    </header>
  );
}
