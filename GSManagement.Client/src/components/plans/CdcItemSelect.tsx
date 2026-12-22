import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search } from "lucide-react";
import { boxClass } from "../../lib/planFormContext";
import { fmtQty } from "../../lib/customs";
import type { CdcOption } from "../../types/customs";

/**
 * Searchable CDC item picker for an invoice line: type part of the item name or its CDC item no.
 * The list opens in a floating layer so the line table's scroll box doesn't cut it off.
 */
export default function CdcItemSelect({
  options,
  value,
  label,
  placeholder,
  balanceOf,
  onChange,
  disabled,
  title,
}: {
  /** Items the line may take (already narrowed to the invoice's list). */
  options: CdcOption[];
  value: string;
  /** What the closed box shows for a value not in `options` (e.g. an item of a closed list). */
  label?: string;
  placeholder: string;
  /** Balance to show beside each item. */
  balanceOf: (o: CdcOption) => number;
  onChange: (id: string) => void;
  disabled?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => String(o.id) === value);
  const shown = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const text = `${o.declareRef} ${o.name}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [options, term]);

  // Place the floating list under the box (above it when there's no room below).
  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const up = window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom;
    setPos({ left: r.left, top: up ? r.top : r.bottom, width: Math.max(r.width, 420), up });
  };
  useLayoutEffect(() => {
    if (open) place();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    // Scrolling the page moves the box: follow it, but not when the list itself scrolls.
    const follow = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) place();
    };
    document.addEventListener("mousedown", outside);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const openList = () => {
    setTerm("");
    setActive(Math.max(0, options.findIndex((o) => String(o.id) === value)));
    setOpen(true);
  };
  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    button.current?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`${boxClass} flex h-8 w-full items-center gap-1 px-2 text-left text-xs disabled:opacity-60`}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openList();
          }
        }}
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`min-w-0 flex-1 truncate ${selected || label ? "text-fg" : "text-fg-3"}`}>
          {selected ? `${selected.declareRef} · ${selected.name}` : label || placeholder}
        </span>
        <ChevronDown size={13} className="shrink-0 text-fg-3" />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            className="fixed z-[60] overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
            style={{
              left: Math.min(pos.left, window.innerWidth - pos.width - 8),
              width: pos.width,
              ...(pos.up ? { bottom: window.innerHeight - pos.top + 4 } : { top: pos.top + 4 }),
            }}
          >
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search size={13} className="text-fg-3" />
              <input
                autoFocus
                className="w-full bg-transparent text-xs text-fg outline-none placeholder:text-fg-3"
                placeholder="Search item name or CDC item no…"
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, shown.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    if (shown[active]) pick(String(shown[active].id));
                  } else if (e.key === "Escape") {
                    // Close only the list, not a popup it sits in.
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(false);
                    button.current?.focus();
                  }
                }}
              />
            </div>
            <ul ref={list} role="listbox" className="max-h-72 overflow-y-auto py-1">
              {value && (
                <li>
                  <button type="button" className="w-full px-3 py-1.5 text-left text-xs text-fg-3 hover:bg-subtle" onClick={() => pick("")}>
                    Clear the item
                  </button>
                </li>
              )}
              {shown.length === 0 && <li className="px-3 py-3 text-center text-xs text-fg-3">No item matches “{term}”.</li>}
              {shown.map((o, i) => {
                const left = balanceOf(o);
                return (
                  <li key={o.id} role="option" aria-selected={String(o.id) === value}>
                    <button
                      type="button"
                      data-i={i}
                      className={`flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-xs ${
                        i === active ? "bg-indigo-50 dark:bg-indigo-500/10" : ""
                      } ${String(o.id) === value ? "font-semibold" : ""}`}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => pick(String(o.id))}
                    >
                      <span className="w-14 shrink-0 font-mono text-fg-3">{o.declareRef}</span>
                      <span className="min-w-0 flex-1 text-fg">{o.name}</span>
                      <span className={`shrink-0 tabular-nums ${left <= 0 ? "text-rose-600" : "text-fg-3"}`}>
                        {fmtQty(left)} {o.unit} left
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
