import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Building2, CheckCheck, Clock, FileWarning, Loader2, Plus, Receipt, Users } from "lucide-react";
import Alert from "../../components/ui/Alert";
import Avatar from "../../components/ui/Avatar";
import EmptyState from "../../components/ui/EmptyState";
import StatCard from "../../components/ui/StatCard";
import JobRow from "../../components/shipment/JobRow";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { fmtDay } from "../../lib/shipment";
import { fetchMyWork } from "../../services/shipmentService";
import type { ShipmentDirection, WorkAlert } from "../../types/shipment";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const ALERT_STYLE: Record<WorkAlert["tone"], string> = {
  danger: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
  warning: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
  info: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400",
};

/**
 * An operator's day: jobs waiting on them (and on colleagues they're covering for), what's
 * overdue or arriving, papers about to expire, and their clients.
 */
export default function MyWorkPage() {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission(Permission.CreateShipment);
  const [filter, setFilter] = useState<ShipmentDirection | "All">("All");
  const work = useAsync(useCallback(() => fetchMyWork(), []), "Could not load your work.");
  const w = work.data;

  const firstName = user?.userName.split(" ").slice(-1)[0] ?? "";
  const waiting = (w?.waiting ?? []).filter((j) => filter === "All" || j.direction === filter);
  const coveringJobs = (w?.waiting ?? []).filter((j) => j.covering).length;
  const mineJobs = (w?.waiting.length ?? 0) - coveringJobs;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-fg">
            {greeting()}, {firstName}
          </h2>
          <p className="mt-1 text-sm text-fg-2">
            {!w
              ? "Loading your queue…"
              : w.waiting.length === 0
                ? "Nothing is waiting on you right now."
                : coveringJobs
                  ? `${w.waiting.length} jobs are waiting on you — ${mineJobs} of yours and ${coveringJobs} you're covering.`
                  : `${w.waiting.length} job${w.waiting.length === 1 ? " is" : "s are"} waiting on you across ${w.clients.length} client${w.clients.length === 1 ? "" : "s"}.`}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to={paths.plans("import")} className="btn btn-secondary">
            Import Plans
          </Link>
          <Link to={paths.plans("export")} className="btn btn-secondary">
            Export Plans
          </Link>
          {canCreate && (
            <Link to={paths.newShipment(filter === "Export" ? "export" : "import")} className="btn btn-primary">
              <Plus size={15} /> New shipment
            </Link>
          )}
        </div>
      </div>

      {work.error && <Alert>{work.error}</Alert>}

      {w?.covering.map((c) => (
        <div
          key={c.userId}
          className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 dark:border-sky-500/20 dark:bg-sky-500/10"
        >
          <Avatar name={c.userName} src={c.imageUrl} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-sky-900 dark:text-sky-100">
              You're covering {c.userName} until {fmtDay(c.until)}
            </div>
            <div className="text-xs text-sky-800 dark:text-sky-300">
              {c.userName} is on leave. {c.jobs ? `${c.jobs} of their jobs are on your list below, marked “Covering”.` : "None of their jobs need anything right now."}{" "}
              They go back automatically when the leave ends.
            </div>
          </div>
          <Users size={18} className="shrink-0 text-sky-600" />
        </div>
      ))}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Waiting on me"
          value={w?.waiting.length ?? 0}
          hint={w ? `Pending or in progress${coveringJobs ? ` · ${coveringJobs} covering` : ""}` : undefined}
          tone="brand"
          loading={work.loading && !w}
        />
        <StatCard
          label="To invoice"
          value={w?.toInvoice.length ?? 0}
          hint="Completed, not invoiced"
          tone={w?.toInvoice.length ? "warning" : "default"}
          loading={work.loading && !w}
        />
        <StatCard label="Arriving in 3 days" value={w?.arrivingSoon ?? 0} hint="Imports by ETA" loading={work.loading && !w} />
        <StatCard
          label="Expiring papers"
          value={w?.expiringPapers ?? 0}
          hint="Within 60 days"
          tone={w?.expiringPapers ? "warning" : "default"}
          loading={work.loading && !w}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_21rem]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-[15px] font-semibold text-fg">Waiting on me</h3>
              <p className="text-xs text-fg-3">Your pending and in-progress shipments · the stage each is at and what it still needs</p>
            </div>
            <div className="segmented" role="group" aria-label="Direction">
              {(["All", "Import", "Export"] as const).map((d) => (
                <button key={d} aria-pressed={filter === d} onClick={() => setFilter(d)}>
                  {d}
                  {w && ` ${d === "All" ? w.waiting.length : w.waiting.filter((j) => j.direction === d).length}`}
                </button>
              ))}
            </div>
          </div>
          {work.loading && !w ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-fg-3">
              <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading…
            </div>
          ) : waiting.length === 0 && !w?.toInvoice.length ? (
            <EmptyState icon={<CheckCheck size={36} />} title="You're all caught up">
              Your pending and in-progress shipments show here until they are completed.
            </EmptyState>
          ) : (
            <div className="divide-y divide-line">
              {waiting.map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </div>
          )}
          {(w?.toInvoice.length ?? 0) > 0 && (
            <>
              <div className="flex items-center gap-2 border-y border-line bg-inset px-5 py-3">
                <Receipt size={15} className="text-violet-600" />
                <div>
                  <h3 className="text-[15px] font-semibold text-fg">To invoice</h3>
                  <p className="text-xs text-fg-3">Completed shipments whose declarations still have documents to issue</p>
                </div>
              </div>
              <div className="divide-y divide-line">
                {w!.toInvoice.map((j) => (
                  <JobRow key={j.id} job={j} showOwner />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-5">
          <div className="card">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <span className="text-[15px] font-semibold text-fg">Needs attention</span>
              {w && w.alerts.length > 0 && <span className="status-tag exception">{w.alerts.length}</span>}
            </div>
            {w && w.alerts.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-fg-3">No expiring papers or late arrivals and departures.</p>
            ) : (
              <ul className="divide-y divide-line">
                {(w?.alerts ?? []).slice(0, 8).map((a, i) => {
                  const Icon = a.kind === "late" ? Clock : a.tone === "danger" ? AlertTriangle : FileWarning;
                  const body = (
                    <>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ALERT_STYLE[a.tone]}`}>
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-fg">{a.title}</span>
                        <span className="block truncate text-xs text-fg-3">{a.detail}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={i}>
                      {a.link ? (
                        <Link to={a.link} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                          {body}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 px-5 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="card">
            <div className="border-b border-line px-5 py-3.5">
              <div className="text-[15px] font-semibold text-fg">My clients</div>
              {w && (
                <div className="text-xs text-fg-3">
                  Primary on {w.clients.filter((c) => c.isPrimary).length} · backup on {w.clients.filter((c) => !c.isPrimary).length}
                </div>
              )}
            </div>
            {w && w.clients.length === 0 ? (
              <EmptyState icon={<Building2 size={28} />} title="No clients yet">
                The Operations Manager assigns clients to you.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {(w?.clients ?? []).map((c) => (
                  <li key={c.id}>
                    <Link to={paths.clientDetail(c.id)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-[10px] font-bold text-fg-2">
                        {c.code ?? c.companyName.slice(0, 3).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-fg">{c.companyName}</span>
                        <span className="block text-xs text-fg-3">
                          {c.coveringFor ? `Covering for ${c.coveringFor}` : `${c.openJobs} open job${c.openJobs === 1 ? "" : "s"}`}
                        </span>
                      </span>
                      <span className={`status-tag ${c.isPrimary ? "completed" : "neutral"}`}>{c.isPrimary ? "Primary" : "Backup"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
