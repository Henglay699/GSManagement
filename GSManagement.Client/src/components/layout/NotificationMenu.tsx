import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bell, CheckCheck, Loader2, Undo2, Users, Workflow as WorkflowIcon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useLeaveNotifications } from "../../context/LeaveNotificationsContext";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { timeAgo } from "../../lib/shipment";
import { fetchLeaveRequests } from "../../services/leaveService";
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from "../../services/shipmentService";
import type { LeaveRequestDto } from "../../types/leave";
import type { AppNotification } from "../../types/shipment";
import Avatar from "../ui/Avatar";

const MAX_LEAVE_ITEMS = 5;
// Must match NotificationService.AddedEvent on the backend.
const ADDED_EVENT = "NotificationAdded";

type Filter = "All" | "Workflow" | "Covering";

const fmtDay = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function NoteIcon({ n }: { n: AppNotification }) {
  const sentBack = /sent .* back/i.test(n.title);
  const tone = sentBack
    ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
    : n.kind === "Covering"
      ? "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
      : "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400";
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
      {sentBack ? <Undo2 size={15} /> : n.kind === "Covering" ? <Users size={15} /> : <WorkflowIcon size={15} />}
    </span>
  );
}

/**
 * The bell: workflow notifications for everyone (jobs handed over, sent back, waiting for
 * approval…), pushed live over the hub, plus pending leave requests for HR.
 */
export default function NotificationMenu({ buttonClass }: { buttonClass: string }) {
  const navigate = useNavigate();
  const { hub, hasPermission } = useAuth();
  const canReview = hasPermission(Permission.ViewLeave);
  const { pendingCount } = useLeaveNotifications();
  const pending = canReview ? pendingCount ?? 0 : 0;

  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<AppNotification[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<Filter>("All");
  const [leave, setLeave] = useState<LeaveRequestDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const loadNotes = useCallback(async () => {
    try {
      const res = await fetchNotifications();
      setNotes(res.items);
      setUnread(res.unreadCount);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load notifications."));
    }
  }, []);

  // Unread count on start and after a reconnect; new ones arrive over the hub.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    if (!hub) return;
    const onAdded = (n: AppNotification) => {
      setNotes((prev) => (prev ? [n, ...prev.filter((p) => p.id !== n.id)] : prev));
      setUnread((u) => u + 1);
    };
    hub.on(ADDED_EVENT, onAdded);
    hub.onreconnected(() => void loadNotes());
    return () => hub.off(ADDED_EVENT, onAdded);
  }, [hub, loadNotes]);

  useEffect(() => {
    if (!open || !canReview) return;
    fetchLeaveRequests({ status: "Pending", pageNumber: 1, pageSize: MAX_LEAVE_ITEMS }).then(
      (page) => setLeave([...page.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      () => setLeave([]),
    );
  }, [open, canReview, pendingCount]);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  const openNote = (n: AppNotification) => {
    if (!n.isRead) {
      setNotes((prev) => prev?.map((p) => (p.id === n.id ? { ...p, isRead: true } : p)) ?? prev);
      setUnread((u) => Math.max(0, u - 1));
      void markNotificationRead(n.id).catch(() => {});
    }
    if (n.link) go(n.link);
  };

  const readAll = async () => {
    setNotes((prev) => prev?.map((p) => ({ ...p, isRead: true })) ?? prev);
    setUnread(0);
    await markAllNotificationsRead().catch(() => {});
  };

  const badge = unread + pending;
  const shown = (notes ?? []).filter((n) => filter === "All" || n.kind === filter);
  const count = (k: Filter) => (notes ?? []).filter((n) => !n.isRead && (k === "All" || n.kind === k)).length;
  const today = new Date().toDateString();
  const todays = shown.filter((n) => new Date(n.createdAt).toDateString() === today);
  const earlier = shown.filter((n) => new Date(n.createdAt).toDateString() !== today);

  const noteRow = (n: AppNotification) => (
    <li key={n.id}>
      <button
        onClick={() => openNote(n)}
        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/60 ${
          n.isRead ? "" : "bg-indigo-50/40 dark:bg-indigo-500/5"
        }`}
      >
        <NoteIcon n={n} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium leading-snug text-slate-800 dark:text-zinc-100">{n.title}</span>
          {n.body && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-zinc-400">{n.body}</span>}
          <span className="mt-1 block text-[11px] text-slate-400 dark:text-zinc-500">{timeAgo(n.createdAt)}</span>
        </span>
        {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-label="Unread" />}
      </button>
    </li>
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={buttonClass}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={badge ? `${badge} unread notifications` : "Notifications"}
        title="Notifications"
      >
        <Bell size={18} />
        {badge > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-bold text-white dark:border-zinc-900">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[24rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between px-4 pb-2 pt-3">
            <span className="text-sm font-bold text-slate-800 dark:text-zinc-100">Notifications</span>
            {unread > 0 && (
              <button onClick={readAll} className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                Mark all read
              </button>
            )}
          </div>
          <div className="flex gap-1.5 border-b border-slate-100 px-4 pb-2.5 dark:border-zinc-800">
            {(["All", "Workflow", "Covering"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  filter === f
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                    : "border border-slate-200 text-slate-500 dark:border-zinc-700 dark:text-zinc-400"
                }`}
              >
                {f === "Workflow" ? "Jobs" : f}
                {count(f) > 0 && ` ${count(f)}`}
              </button>
            ))}
          </div>

          <div className="max-h-[26rem] overflow-y-auto">
            {canReview && pending > 0 && filter === "All" && (
              <>
                <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Leave to review</div>
                {leave === null ? (
                  <div className="flex justify-center py-4 text-slate-400">
                    <Loader2 size={16} className="animate-spin" />
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {leave.map((r) => (
                      <li key={r.id}>
                        <button
                          onClick={() => go(paths.leaveDetail(r.id))}
                          className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                        >
                          <Avatar name={r.userName} src={r.userImageUrl} size="sm" />
                          <span className="min-w-0 flex-1 text-[13px] text-slate-600 dark:text-zinc-300">
                            <span className="font-semibold text-slate-800 dark:text-zinc-100">{r.userName}</span> ·{" "}
                            {r.isHalfDay ? `half-day ${r.leaveType.toLowerCase()}` : r.leaveType.toLowerCase()} · {fmtDay(r.startDate)}
                            {r.endDate.slice(0, 10) !== r.startDate.slice(0, 10) && ` – ${fmtDay(r.endDate)}`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {error ? (
              <p className="px-4 py-6 text-center text-xs text-rose-600 dark:text-rose-400">{error}</p>
            ) : notes === null ? (
              <div className="flex items-center justify-center py-8 text-slate-400">
                <Loader2 size={18} className="animate-spin" />
              </div>
            ) : shown.length === 0 ? (
              !(canReview && pending > 0 && filter === "All") && (
                <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">
                  <CheckCheck size={22} className="text-emerald-500" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">You're all caught up</p>
                  <p className="text-xs text-slate-400 dark:text-zinc-500">Jobs handed to you or sent back show up here.</p>
                </div>
              )
            ) : (
              <>
                {todays.length > 0 && (
                  <>
                    <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Today</div>
                    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{todays.map(noteRow)}</ul>
                  </>
                )}
                {earlier.length > 0 && (
                  <>
                    <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Earlier</div>
                    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">{earlier.map(noteRow)}</ul>
                  </>
                )}
              </>
            )}
          </div>

          {canReview && (
            <button
              onClick={() => go(paths.leaveRequests)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-2.5 text-xs font-semibold text-indigo-600 transition-colors hover:bg-slate-50 dark:border-zinc-800 dark:text-indigo-400 dark:hover:bg-zinc-800"
            >
              View all leave requests <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
