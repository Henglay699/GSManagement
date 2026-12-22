import { useCallback, useState } from "react";
import CdcPanel from "../../components/cdc/CdcPanel";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Clock, Crown, FileText, Loader2, Pencil, Plus, Ship, Trash2 } from "lucide-react";
import Alert from "../../components/ui/Alert";
import { useToast } from "../../context/ToastContext";
import Avatar from "../../components/ui/Avatar";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import EmptyState from "../../components/ui/EmptyState";
import ClientFormModal from "../../components/client/ClientFormModal";
import PaperFormModal from "../../components/client/PaperFormModal";
import JobRow from "../../components/shipment/JobRow";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { daysUntil, fmtDay } from "../../lib/shipment";
import { fetchClient } from "../../services/clientService";
import { deleteClientPaper, fetchClientPapers, fetchShipments } from "../../services/shipmentService";
import type { ClientPaper } from "../../types/shipment";

type Tab = "overview" | "papers" | "cdc" | "shipments";

function Expiry({ date }: { date?: string | null }) {
  if (!date) return <span className="status-tag neutral">No expiry</span>;
  const left = daysUntil(date);
  if (left < 0) return <span className="status-tag exception">Expired</span>;
  if (left <= 60) return <span className={`status-tag ${left <= 30 ? "exception" : "pending"}`}>Expires in {left} days</span>;
  return <span className="status-tag paid">Valid</span>;
}

/** One client: details and operators, the papers GS keeps for them, and their jobs. */
export default function ClientDetailPage() {
  const { id } = useParams();
  const clientId = Number(id);
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission(Permission.UpdateClient);
  const canSeeShipments = hasPermission(Permission.ViewShipment);
  const canCreateShipment = hasPermission(Permission.CreateShipment);
  const seeAll = hasPermission(Permission.ViewAllClients);
  const canDelete = hasPermission(Permission.DeleteClient) && seeAll;

  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "overview";
  const setTab = (t: Tab) => setParams(t === "overview" ? {} : { tab: t }, { replace: true });

  const client = useAsync(useCallback(() => fetchClient(clientId), [clientId]), "Could not load the client.");
  const papers = useAsync(useCallback(() => fetchClientPapers(clientId), [clientId]), "Could not load the papers.");
  const jobs = useAsync(
    useCallback(
      () => (canSeeShipments ? fetchShipments({ clientId, pageSize: 100 }) : Promise.resolve(null)),
      [clientId, canSeeShipments],
    ),
    "Could not load the shipments.",
  );

  const [editing, setEditing] = useState(false);
  const [paper, setPaper] = useState<ClientPaper | "new" | null>(null);
  const [removing, setRemoving] = useState<ClientPaper | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const c = client.data;
  if (client.error) return <Alert>{client.error}</Alert>;
  if (!c)
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-xs text-fg-3">
        <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading client…
      </div>
    );

  const list = papers.data ?? [];
  const expiring = [
    ...list.filter((p) => p.validUntil && daysUntil(p.validUntil) <= 60).map((p) => ({ name: p.title ?? p.typeLabel, date: p.validUntil! })),
    ...(c.cdcValidUntil && daysUntil(c.cdcValidUntil) <= 60 && !list.some((p) => p.type === "CdcMasterList")
      ? [{ name: "CDC master list", date: c.cdcValidUntil }]
      : []),
  ];
  const openJobs = (jobs.data?.items ?? []).filter((j) => j.status !== "Completed" && j.status !== "Cancelled");
  const primary = c.operators.find((o) => o.isPrimary);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await deleteClientPaper(clientId, removing.id);
      toast.success(`${removing.title ?? removing.typeLabel} was removed.`);
      void papers.reload();
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove the paper."));
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }

  const tabs: { key: Tab; label: string; count?: number; hidden?: boolean }[] = [
    { key: "overview", label: "Overview" },
    { key: "papers", label: "Customs papers", count: expiring.length || undefined },
    { key: "cdc", label: "CDC master list" },
    { key: "shipments", label: "Shipments", count: jobs.data?.totalCount, hidden: !canSeeShipments },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-2xl font-bold tracking-tight text-fg">{c.companyName}</h2>
            {c.companyNameKm && <span className="text-lg text-fg-3">{c.companyNameKm}</span>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {c.code && <span className="status-tag neutral">Code {c.code}</span>}
            {c.businessType && <span className="status-tag neutral">{c.businessType}</span>}
            {c.cdcNo && <span className="status-tag paid">QIP duty-free</span>}
            <span className={`status-tag ${c.isActive ? "progress" : "neutral"}`}>{c.isActive ? "Active" : "Inactive"}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {canUpdate && (
            <button className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Pencil size={14} /> Edit client
            </button>
          )}
          {canCreateShipment && c.isActive && (
            <Link to={paths.newShipment("import", c.id)} className="btn btn-primary">
              <Plus size={15} /> New shipment
            </Link>
          )}
        </div>
      </div>

      <div className="card grid grid-cols-2 overflow-hidden sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["VAT TIN", c.vat],
          ["Contact", c.contactName],
          ["Phone", c.phone],
          ["Operator", primary?.userName ?? "No operator"],
          ["Backup", c.operators.filter((o) => !o.isPrimary).map((o) => o.userName).join(", ") || "—"],
          ["Open jobs", canSeeShipments ? String(openJobs.length) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0 border-line px-4 py-3 [&:not(:last-child)]:border-r">
            <div className="text-[11px] font-medium text-fg-3">{k}</div>
            <div className="truncate text-[13px] font-medium text-fg">{v || "—"}</div>
          </div>
        ))}
      </div>

      {error && <Alert>{error}</Alert>}

      <div className="flex gap-6 overflow-x-auto border-b border-line" role="tablist">
        {tabs
          .filter((t) => !t.hidden)
          .map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-0.5 pb-2.5 text-sm transition-colors ${
                tab === t.key ? "border-indigo-600 font-semibold text-indigo-600 dark:text-indigo-400" : "border-transparent text-fg-2 hover:text-fg"
              }`}
            >
              {t.label}
              {t.count ? <span className="ml-1.5 text-xs text-fg-3">{t.count}</span> : null}
            </button>
          ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="card p-5">
            <h3 className="mb-4 text-[15px] font-semibold text-fg">Company details</h3>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
              {[
                ["Company name", c.companyName],
                ["Khmer name", c.companyNameKm],
                ["VAT TIN", c.vat],
                ["Business type", c.businessType],
                ["Contact person", c.contactName],
                ["Phone", c.phone],
                ["Email", c.email],
                ["CDC master list", c.cdcNo ? `${c.cdcNo}${c.cdcValidUntil ? ` · until ${fmtDay(c.cdcValidUntil, true)}` : ""}${c.openCdcLists > 1 ? ` (+${c.openCdcLists - 1} more open)` : ""}` : null],
                ["Address", c.address],
                ["Notes", c.notes],
              ].map(([k, v]) => (
                <div key={k} className={k === "Address" || k === "Notes" ? "sm:col-span-2" : undefined}>
                  <dt className="text-xs text-fg-3">{k}</dt>
                  <dd className="whitespace-pre-line font-medium text-fg">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="card">
            <div className="border-b border-line px-5 py-3.5">
              <div className="text-[15px] font-semibold text-fg">Operators</div>
              <div className="text-xs text-fg-3">The primary owns the jobs; backups cover when they're away.</div>
            </div>
            {c.operators.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-fg-3">No operator yet. The Operations Manager assigns one on Clients.</p>
            ) : (
              <ul className="divide-y divide-line">
                {c.operators.map((o) => (
                  <li key={o.userId} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={o.userName} src={o.imageUrl} />
                    <span className="flex-1 text-[13px] font-medium text-fg">{o.userName}</span>
                    {o.isPrimary ? (
                      <span className="status-tag completed">
                        <Crown size={11} /> Primary
                      </span>
                    ) : (
                      <span className="status-tag neutral">Backup</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === "papers" && (
        <div className="space-y-5">
          {expiring.length > 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/20 dark:bg-amber-500/10">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/20">
                <Clock size={17} />
              </span>
              <div className="text-amber-900 dark:text-amber-200">
                <div className="text-sm font-semibold">
                  {expiring.length} paper{expiring.length === 1 ? "" : "s"} expire within 60 days
                </div>
                <div className="text-xs">
                  {expiring.map((e) => `${e.name} on ${fmtDay(e.date)}`).join(" · ")}. Renew now so shipments aren't held at customs.
                </div>
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h3 className="text-[15px] font-semibold text-fg">Papers on file</h3>
                <p className="text-xs text-fg-3">Letters and certificates GS needs to clear this client's cargo.</p>
              </div>
              {canUpdate && (
                <button className="btn btn-secondary" onClick={() => setPaper("new")}>
                  <Plus size={14} /> Add paper
                </button>
              )}
            </div>
            {papers.error && (
              <div className="p-4">
                <Alert>{papers.error}</Alert>
              </div>
            )}
            {papers.loading && !papers.data ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-fg-3">
                <Loader2 size={16} className="animate-spin" /> Loading…
              </div>
            ) : list.length === 0 && !c.cdcNo ? (
              <EmptyState icon={<FileText size={32} />} title="No papers yet">
                Add the authorization letter, CDC master list and certificates so expiry dates are tracked.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Paper</th>
                      <th>Number</th>
                      <th>Valid until</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.cdcNo && !list.some((p) => p.type === "CdcMasterList") && (
                      <tr>
                        <td>
                          <div className="text-[13px] font-medium text-fg">CDC / QIP master list</div>
                          <div className="text-[11px] text-fg-3">
                            {c.openCdcLists > 1 ? `Runs out first of ${c.openCdcLists} open lists · ` : ""}
                            <Link to={paths.cdc(c.id)} className="text-indigo-600 hover:underline dark:text-indigo-400">
                              CDC page
                            </Link>
                          </div>
                        </td>
                        <td>{c.cdcNo}</td>
                        <td>{fmtDay(c.cdcValidUntil, true)}</td>
                        <td>
                          <Expiry date={c.cdcValidUntil} />
                        </td>
                        <td />
                      </tr>
                    )}
                    {list.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-fg-3">
                              <FileText size={15} />
                            </span>
                            <div>
                              <div className="text-[13px] font-medium text-fg">{p.title ?? p.typeLabel}</div>
                              <div className="text-[11px] text-fg-3">{p.title ? p.typeLabel : p.notes ?? ""}</div>
                            </div>
                          </div>
                        </td>
                        <td>{p.number ?? "—"}</td>
                        <td>{p.validUntil ? fmtDay(p.validUntil, true) : "No expiry"}</td>
                        <td>
                          <Expiry date={p.validUntil} />
                        </td>
                        <td>
                          <div className="flex justify-end gap-1">
                            {p.url && (
                              <a className="btn btn-sm btn-ghost" href={p.url} target="_blank" rel="noreferrer">
                                View
                              </a>
                            )}
                            {canUpdate && (
                              <>
                                <button className="btn-icon h-8 w-8" onClick={() => setPaper(p)} aria-label={`Edit ${p.typeLabel}`}>
                                  <Pencil size={14} />
                                </button>
                                <button
                                  className="btn-icon h-8 w-8 text-rose-600"
                                  onClick={() => setRemoving(p)}
                                  aria-label={`Remove ${p.typeLabel}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "cdc" && <CdcPanel clientId={clientId} />}

      {tab === "shipments" && canSeeShipments && (
        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h3 className="text-[15px] font-semibold text-fg">Shipments</h3>
            <p className="text-xs text-fg-3">
              {openJobs.length} open · {(jobs.data?.totalCount ?? 0) - openJobs.length} completed or cancelled
            </p>
          </div>
          {jobs.loading && !jobs.data ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-fg-3">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (jobs.data?.items.length ?? 0) === 0 ? (
            <EmptyState icon={<Ship size={32} />} title="No shipments yet" />
          ) : (
            <div className="divide-y divide-line">
              {jobs.data!.items.map((j) => (
                <JobRow key={j.id} job={j} showOwner />
              ))}
            </div>
          )}
        </div>
      )}

      {editing && (
        <ClientFormModal
          client={c}
          assignsToMe={false}
          canDeactivate={canDelete}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            client.setData(saved);
            toast.success(`${saved.companyName} was saved.`);
          }}
        />
      )}
      {paper && (
        <PaperFormModal
          clientId={clientId}
          paper={paper === "new" ? null : paper}
          onClose={() => setPaper(null)}
          onSaved={(p) => {
            setPaper(null);
            toast.success(`${p.title ?? p.typeLabel} was saved.`);
            void papers.reload();
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this paper?"
          message={`${removing.title ?? removing.typeLabel} and its scan will be deleted.`}
          confirmLabel="Remove"
          busyLabel="Removing..."
          busy={busy}
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
