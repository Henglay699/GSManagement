import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsUpDown } from "lucide-react";
import { homeOf, rememberWorkspace, type Workspace, type WorkspaceKey } from "../../lib/workspaces";
import type { Permission } from "../../lib/permissions";

/**
 * The workspace picker at the top of the sidebar: shows where you are, and lists every
 * workspace you can open with what's waiting in each. Picking one opens its home.
 * Alt + 1…5 switches directly.
 */
export default function WorkspaceSwitcher({
  available,
  active,
  can,
  counts,
  collapsed,
  onNavigate,
}: {
  available: Workspace[];
  active: Workspace;
  can: (p: Permission) => boolean;
  counts: Partial<Record<WorkspaceKey, number>>;
  collapsed: boolean;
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
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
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
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => !single && setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? `${active.label} workspace` : undefined}
        className={`relative flex w-full items-center rounded-xl border border-slate-200 bg-slate-50/80 py-2 text-left transition-colors dark:border-zinc-800 dark:bg-zinc-800/40 ${
          single ? "cursor-default" : "hover:border-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
        } ${collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"}`}
      >
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active.tone}`}>{active.icon}</span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Workspace</span>
              <span className="block truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">{active.label}</span>
            </span>
            {others > 0 && <span className="h-2 w-2 rounded-full bg-rose-500" aria-label="Items waiting in other workspaces" />}
            {!single && <ChevronsUpDown size={15} className="shrink-0 text-slate-400" />}
          </>
        )}
        {collapsed && others > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" />}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-50 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 ${
            collapsed ? "left-full top-0 ml-3" : "left-0 right-0 top-full mt-2 w-auto"
          }`}
        >
          <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Switch workspace</div>
          {available.map((w, i) => {
            const here = w.key === active.key;
            const n = counts[w.key] ?? 0;
            return (
              <button
                key={w.key}
                type="button"
                role="menuitem"
                onClick={() => go(w)}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                  here ? "bg-indigo-50 dark:bg-indigo-950/50" : "hover:bg-slate-100 dark:hover:bg-zinc-800"
                }`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${w.tone}`}>{w.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800 dark:text-zinc-100">{w.label}</span>
                  <span className="block truncate text-[11px] text-slate-500 dark:text-zinc-400">{w.description}</span>
                </span>
                {n > 0 && <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{n}</span>}
                {here ? (
                  <Check size={15} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
                ) : (
                  i < 9 && <kbd className="hidden shrink-0 rounded border border-slate-200 px-1 text-[10px] text-slate-400 sm:inline dark:border-zinc-700">Alt {i + 1}</kbd>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
