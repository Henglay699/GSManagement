import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsUpDown } from "lucide-react";
import { homeOf, rememberWorkspace, type Workspace, type WorkspaceKey } from "../../lib/workspaces";
import type { Permission } from "../../lib/permissions";

/**
 * The workspace picker under the sidebar's brand: shows where you are, and lists every
 * workspace you can open with what's waiting in each. Picking one opens its home.
 * Alt + 1…9 switches directly.
 */
export default function WorkspaceSwitcher({
  available,
  active,
  can,
  counts,
  onNavigate,
}: {
  available: Workspace[];
  active: Workspace;
  can: (p: Permission) => boolean;
  counts: Partial<Record<WorkspaceKey, number>>;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const go = (w: Workspace) => {
    setOpen(false);
    rememberWorkspace(w.key);
    navigate(homeOf(w, can));
    onNavigate?.();
  };
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Alt + number jumps to a workspace (Ctrl + number is the browser's tab switch).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const i = Number(e.code.replace("Digit", "")) - 1;
      if (Number.isInteger(i) && i >= 0 && i < available.length) {
        e.preventDefault();
        goRef.current(available[i]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [available]);

  const others = Object.entries(counts)
    .filter(([k]) => k !== active.key)
    .reduce((a, [, n]) => a + (n ?? 0), 0);
  const single = available.length < 2;

  return (
    <div ref={ref} className="ws-switch">
      <button
        type="button"
        className="ws-trigger"
        disabled={single}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${active.label} workspace`}
      >
        <span className="ws-chip">{active.icon}</span>
        <span className="ws-text">
          <span className="ws-label">Workspace</span>
          <span className="ws-name">{active.label}</span>
        </span>
        {others > 0 && <span className="ws-dot" aria-label="Items waiting in other workspaces" />}
        {!single && <ChevronsUpDown />}
      </button>

      {open && (
        <div role="menu" className="ws-menu">
          <div className="ws-menu-head">Switch workspace</div>
          {available.map((w, i) => {
            const here = w.key === active.key;
            const n = counts[w.key] ?? 0;
            return (
              <button
                key={w.key}
                type="button"
                role="menuitem"
                onClick={() => go(w)}
                className={`ws-option${here ? " current" : ""}`}
              >
                <span className="ws-chip">{w.icon}</span>
                <span className="ws-text">
                  <span className="ws-name">{w.label}</span>
                  <span className="ws-option-desc">{w.description}</span>
                </span>
                {n > 0 && <span className="ws-count">{n}</span>}
                {here ? <Check /> : i < 9 && <kbd className="ws-kbd">Alt {i + 1}</kbd>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
