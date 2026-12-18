import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { CalendarCheck, Fingerprint, LogOut, Plane, UserCog } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { paths } from "../../lib/paths";
import ConfirmDialog from "../ui/ConfirmDialog";

/**
 * Top-bar profile, as in the reference app: avatar, name and email; the chevron opens the
 * menu. This app's menu also has the employee's own pages (Today, My Attendance, My Leave).
 */
export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // Close after navigating anywhere.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  if (!user) return null;

  const pages = [
    { text: "Today", path: paths.myToday, icon: <Fingerprint /> },
    { text: "My Attendance", path: paths.myAttendance, icon: <CalendarCheck /> },
    { text: "My Leave", path: paths.myLeaves, icon: <Plane /> },
    { text: "My Profile", path: paths.profile, icon: <UserCog /> },
  ];
  const here = (p: string) => pathname === p || pathname.startsWith(`${p}/`);

  return (
    <div className="profile-wrap" ref={box}>
      <button
        type="button"
        className="profile-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={user.userName}
      >
        <span className="profile-avatar">
          {user.imageUrl ? (
            <img src={user.imageUrl} alt="" />
          ) : (
            <span aria-hidden="true">{user.userName.charAt(0).toUpperCase()}</span>
          )}
        </span>
        <span className="profile-text">
          <span className="profile-name">{user.userName}</span>
          <span className="profile-email">{user.email}</span>
        </span>
        <svg
          className={`profile-chevron${open ? " up" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="profile-menu" role="menu">
          <div className="profile-menu-head">
            <span className="profile-name">{user.userName}</span>
            <span className="profile-email">{user.roles.join(", ") || user.email}</span>
          </div>
          {pages.map((p) => (
            <button
              key={p.path}
              type="button"
              role="menuitem"
              className={`profile-menu-item${here(p.path) ? " current" : ""}`}
              onClick={() => navigate(p.path)}
            >
              {p.icon}
              {p.text}
            </button>
          ))}
          <div className="profile-menu-sep" />
          <button
            type="button"
            role="menuitem"
            className="profile-menu-item danger"
            onClick={() => {
              setOpen(false);
              setConfirmLogout(true);
            }}
          >
            <LogOut />
            Sign out
          </button>
        </div>
      )}

      {/* On <body>: inside the top bar, the sidebar would paint over the dialog's backdrop. */}
      {confirmLogout && createPortal(
        <ConfirmDialog
          title="Sign out"
          message="Are you sure you want to sign out?"
          confirmLabel="Sign out"
          busyLabel="Signing out..."
          busy={loggingOut}
          onConfirm={async () => {
            setLoggingOut(true);
            await logout();
          }}
          onCancel={() => setConfirmLogout(false)}
        />,
        document.body,
      )}
    </div>
  );
}
