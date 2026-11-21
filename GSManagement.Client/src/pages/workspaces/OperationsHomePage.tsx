import { useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowDownToLine, ArrowRight, ArrowUpFromLine, CheckCircle2, Clock, FileWarning, Inbox, Plus } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import JobRow from "../../components/shipment/JobRow";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { fetchMyWork, fetchShipments } from "../../services/shipmentService";
import type { PlansSummary, ShipmentDirection } from "../../types/shipment";

const kindOf = (d: ShipmentDirection) => (d === "Import" ? "import" : "export");

function DirectionPanel({ direction, summary, loading }: { direction: ShipmentDirection; summary?: PlansSummary; loading: boolean }) {
  const navigate = useNavigate();
  const kind = kindOf(direction);
  const to = (status?: string) => `${paths.plans(kind)}${status ? `?status=${status}` : ""}`;
  const Icon = direction === "Import" ? ArrowDownToLine : ArrowUpFromLine;
  return (
    <section className="card overflow-hidden">
      <div className="card-header">
        <h2 className="card-title flex items-center gap-2">
          <Icon size={16} className="text-indigo-600" /> {direction}s
        </h2>
        <Link to={to()} className="flex items-center gap-1 text-xs font-medium text-accent hover:underline">
          {direction} Plans <ArrowRight size={12} />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
        {[
          { label: "In progress", value: summary?.inProgress, status: "InProgress", tone: "brand" as const },
          { label: "Pending", value: summary?.pending, status: "Pending", tone: "warning" as const },
          { label: "Exception", value: summary?.exception, status: "Exception", tone: summary?.exception ? ("danger" as const) : ("default" as const) },
          { label: "Not invoiced", value: summary?.notInvoiced, status: "notInvoiced", tone: summary?.notInvoiced ? ("violet" as const) : ("default" as const) },
        ].map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value ?? 0} tone={c.tone} loading={loading} onClick={() => navigate(to(c.status))} />
        ))}
      </div>
    </section>
  );
}

/**
 * The Operations workspace home: imports and exports at a glance, shipments held by an
 * exception, what's waiting on me, and late arrivals or departures.
 */
export default function OperationsHomePage() {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission(Permission.CreateShipment);
  const imports = useAsync(useCallback(() => fetchShipments({ direction: "Import", pageSize: 1 }), []), "Could not load imports.");
  const exports = useAsync(useCallback(() => fetchShipments({ direction: "Export", pageSize: 1 }), []), "Could not load exports.");
  const exceptions = useAsync(useCallback(() => fetchShipments({ status: "Exception", pageSize: 6 }), []), "Could not load exceptions.");
  const work = useAsync(useCallback(() => fetchMyWork(), []), "Could not load your work.");
  const w = work.data;
  const error = imports.error ?? exports.error ?? exceptions.error ?? work.error;
  const late = (w?.alerts ?? []).filter((a) => a.kind === "late");
  const papers = (w?.alerts ?? []).filter((a) => a.kind !== "late");

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Operations"
        description={`Hello ${user?.userName.split(" ").slice(-1)[0] ?? ""}. Here is where every shipment stands today.`}
        actions={
          canCreate && (
            <>
              <Link to={paths.newShipment("import")} className="btn btn-secondary">
                <Plus size={15} /> New import
              </Link>
              <Link to={paths.newShipment("export")} className="btn btn-primary">
                <Plus size={15} /> New export
              </Link>
            </>
          )
        }
      />
      {error && <Alert>{error}</Alert>}

      <div className="grid gap-5 xl:grid-cols-2">
        <DirectionPanel direction="Import" summary={imports.data?.summary} loading={imports.loading && !imports.data} />
        <DirectionPanel direction="Export" summary={exports.data?.summary} loading={exports.loading && !exports.data} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <div className="card-header">
              <h2 className="card-title flex items-center gap-2">
                <Inbox size={16} className="text-indigo-600" /> Waiting on me
                {!!w?.waiting.length && <span className="status-tag progress">{w.waiting.length}</span>}
              </h2>
              <Link to={paths.myWork} className="flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                My Work <ArrowRight size={12} />
              </Link>
            </div>
            {work.loading && !w ? (
              <div className="h-40 animate-pulse bg-subtle" />
            ) : !w?.waiting.length ? (
              <EmptyState icon={<CheckCircle2 size={28} className="text-emerald-500" />} title="Nothing waiting on you" />
            ) : (
              <div className="divide-y divide-line">
                {w.waiting.slice(0, 6).map((j) => (
                  <JobRow key={j.id} job={j} />
                ))}
              </div>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="card-header">
              <h2 className="card-title flex items-center gap-2">
                <AlertTriangle size={16} className="text-rose-500" /> Held by an exception
              </h2>
              <span className="text-xs text-fg-3">{exceptions.data?.totalCount ?? 0} shipments</span>
            </div>
            {exceptions.loading && !exceptions.data ? (
              <div className="h-24 animate-pulse bg-subtle" />
            ) : !exceptions.data?.items.length ? (
              <EmptyState icon={<CheckCircle2 size={28} className="text-emerald-500" />} title="No shipment is held" />
            ) : (
              <div className="divide-y divide-line">
                {exceptions.data.items.map((j) => (
                  <JobRow key={j.id} job={j} showOwner />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          {[
            { title: "Late arrivals & departures", icon: Clock, items: late, empty: "Everything is on schedule." },
            { title: "Client papers expiring", icon: FileWarning, items: papers, empty: "No papers expire within 60 days." },
          ].map((p) => (
            <section key={p.title} className="card overflow-hidden">
              <div className="card-header">
                <h2 className="card-title flex items-center gap-2">
                  <p.icon size={16} className="text-amber-500" /> {p.title}
                </h2>
                {p.items.length > 0 && <span className="status-tag pending">{p.items.length}</span>}
              </div>
              {p.items.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-fg-3">{work.loading && !w ? "Loading…" : p.empty}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {p.items.slice(0, 6).map((a, i) => (
                    <li key={i}>
                      <Link to={a.link ?? paths.myWork} className="block px-5 py-3 hover:bg-subtle">
                        <span className="block text-[13px] font-medium text-fg">{a.title}</span>
                        <span className="block truncate text-xs text-fg-3">{a.detail}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
}
