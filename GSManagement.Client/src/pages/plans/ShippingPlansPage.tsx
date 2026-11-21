import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ChevronsLeftRight, Clock, Layers, Loader2, Pin, Plus, Receipt, Search, Ship, Timer, X } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { countryName } from "../../lib/countries";
import { fmtMoney, fmtQty } from "../../lib/customs";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { CLEARANCE_LABEL, STATUS_LABEL, STATUS_TONE, fmtDay, freightShort } from "../../lib/shipment";
import { fetchClients } from "../../services/clientService";
import { fetchShipments } from "../../services/shipmentService";
import type { PlanRow, ShipmentStatus } from "../../types/shipment";

const PAGE_SIZE = 50;
type Card = "all" | ShipmentStatus | "notInvoiced";

interface Col {
  key: string;
  label: string;
  cell: (r: PlanRow) => ReactNode;
  extra?: boolean;
  right?: boolean;
  width?: string;
}

const list = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(", ") || "—";
const day = (d?: string | null) => (d ? fmtDay(d, true) : "—");
const BILLING_TONE: Record<PlanRow["billing"], string> = { Invoiced: "paid", "To issue": "pending", "No charges": "neutral", "Not yet": "neutral" };

function columns(imp: boolean): Col[] {
  const common: Col[] = [
    { key: "invoice", label: "Invoice No.", cell: (r) => list(r.invoiceNos), width: "w-36" },
    { key: "hbl", label: imp ? "HBL / HAWB" : "Booking", cell: (r) => (imp ? r.hblNo : r.bookingNo) || "—" },
    { key: "ctnr", label: "Ctnr No.", cell: (r) => (r.freight === "Air" ? "AIR" : r.loadType === "Lcl" && !r.containers.length ? "LCL" : list(r.containers.map((c) => c.containerNo))) },
  ];
  const sched: Col[] = imp
    ? [{ key: "eta", label: "ETA Port", cell: (r) => (r.ata ? <span title={`ETA ${day(r.eta)}`}>{day(r.ata)} <span className="text-[10px] font-bold text-indigo-600">ATA</span></span> : day(r.eta)) }]
    : [
        { key: "etd", label: "ETD", cell: (r) => day(r.etd) },
        { key: "atd", label: "ATD", cell: (r) => day(r.atd) },
      ];
  const decl: Col[] = [
    { key: "dno", label: "Declare No.", cell: (r) => list(r.declarationNos) },
    { key: "ddate", label: "Declare Date", cell: (r) => day(r.declarationDate) },
    { key: "fwd", label: "Forwarder", cell: (r) => r.forwarderName || "—", width: "max-w-44" },
    { key: "port", label: "Port", cell: (r) => <span title={r.portName ?? undefined}>{r.portCode || "—"}</span> },
  ];
  const extra: Col[] = imp
    ? [
        { key: "shipper", label: "Shipper", cell: (r) => r.shipperName || "—", extra: true, width: "max-w-44" },
        { key: "origin", label: "Origin", cell: (r) => countryName(r.country) || "—", extra: true },
        { key: "qty", label: "Quantity", cell: (r) => (r.quantity ? `${fmtQty(r.quantity)} ${r.quantityUnit ?? ""}` : "—"), extra: true, right: true },
        { key: "gw", label: "G.W (KGS)", cell: (r) => (r.grossWeightKg ? fmtQty(r.grossWeightKg) : "—"), extra: true, right: true },
        { key: "cbm", label: "CBM", cell: (r) => (r.cbm ? fmtQty(r.cbm) : "—"), extra: true, right: true },
        { key: "vessel", label: "Vessel / Voy.", cell: (r) => list([r.vessel, r.voyageNo]), extra: true },
        { key: "fty", label: "Arrive FTY", cell: (r) => day(r.arriveFty), extra: true },
        { key: "fob", label: "Amount (USD)", cell: (r) => (r.totalFob ? fmtMoney(r.totalFob) : "—"), extra: true, right: true },
      ]
    : [
        { key: "consignee", label: "Consignee", cell: (r) => r.consigneeName || "—", extra: true, width: "max-w-44" },
        { key: "dest", label: "Destination", cell: (r) => countryName(r.country) || "—", extra: true },
        { key: "crd", label: "CRD", cell: (r) => day(r.crd), extra: true },
        { key: "po", label: "PO No.", cell: (r) => r.poNo || "—", extra: true },
        { key: "style", label: "Style", cell: (r) => r.styleNo || "—", extra: true },
        { key: "pcs", label: "PCS", cell: (r) => (r.pcs ? fmtQty(r.pcs) : "—"), extra: true, right: true },
        { key: "ctns", label: "CTNS", cell: (r) => (r.ctns ? fmtQty(r.ctns) : "—"), extra: true, right: true },
        { key: "cbm", label: "CBM", cell: (r) => (r.cbm ? fmtQty(r.cbm) : "—"), extra: true, right: true },
        { key: "fob", label: "Total FOB", cell: (r) => (r.totalFob ? fmtMoney(r.totalFob) : "—"), extra: true, right: true },
        { key: "vessel", label: "Vessel / Voy.", cell: (r) => list([r.vessel, r.voyageNo]), extra: true },
        { key: "thc", label: "THC No.", cell: (r) => r.thcHblNo || "—", extra: true },
        { key: "co", label: "CO", cell: (r) => list([r.coForm, r.coNumber || r.coStatus]), extra: true },
      ];
  const tail: Col[] = [
    { key: "stage", label: "Stage", cell: (r) => (r.status === "Completed" ? "Done" : <span title={r.missing.length ? `Missing: ${r.missing.join(", ")}` : undefined}>{r.stageLabel} <span className="text-[11px] text-fg-3">{r.stagesDone}/{r.stageCount}</span></span>), extra: true },
    { key: "owner", label: "Operator", cell: (r) => r.owner?.userName ?? "—", extra: true },
    {
      key: "status",
      label: "Status",
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <span className={`status-tag ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
          {r.status !== "Cancelled" && r.clearanceStatus !== "Pending" && <span className={`status-tag ${STATUS_TONE[r.clearanceStatus]}`}>{CLEARANCE_LABEL[r.clearanceStatus]}</span>}
        </div>
      ),
    },
    { key: "billing", label: "Billing", cell: (r) => <span className={`status-tag ${BILLING_TONE[r.billing]}`}>{r.billing}</span> },
  ];
  return [...common, ...sched, ...decl, ...extra, ...tail];
}

/** The Import Plans or Export Plans: status cards, filters and every shipment as one wide table. */
export default function ShippingPlansPage({ kind }: { kind: "import" | "export" }) {
  const imp = kind !== "export";
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(Permission.CreateShipment);
  const seeAllClients = hasPermission(Permission.ViewAllClients);
  const [params, setParams] = useSearchParams();

  const card = (params.get("status") as Card) || "all";
  const month = params.get("month") ?? "";
  const clientId = params.get("clientId") ?? "";
  const setParam = (k: string, v: string) =>
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (v) n.set(k, v);
        else n.delete(k);
        if (k !== "page") n.delete("page");
        return n;
      },
      { replace: true },
    );
  const page = Number(params.get("page") ?? 1) || 1;

  const [search, setSearch] = useState(params.get("q") ?? "");
  const debounced = useDebouncedValue(search);
  const [expand, setExpand] = useState(() => localStorage.getItem("plans.expand") === "1");
  const [freeze, setFreeze] = useState(() => localStorage.getItem("plans.freeze") !== "0");
  const [mine, setMine] = useState(false);
  const [clients, setClients] = useState<{ id: number; name: string }[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem("plans.expand", expand ? "1" : "0");
      localStorage.setItem("plans.freeze", freeze ? "1" : "0");
    } catch {
      /* storage can be unavailable */
    }
  }, [expand, freeze]);

  useEffect(() => {
    fetchClients({ scope: seeAllClients ? "all" : "mine", pageSize: 500 }).then(
      (r) => setClients(r.items.map((c) => ({ id: c.id, name: c.companyName }))),
      () => setClients([]),
    );
  }, [seeAllClients]);

  const data = useAsync(
    useCallback(
      () =>
        fetchShipments({
          direction: imp ? "Import" : "Export",
          search: debounced.trim() || undefined,
          month: month || undefined,
          clientId: clientId ? Number(clientId) : undefined,
          status: card !== "all" && card !== "notInvoiced" ? card : undefined,
          notInvoiced: card === "notInvoiced" || undefined,
          scope: mine ? "mine" : "all",
          pageNumber: page,
          pageSize: PAGE_SIZE,
        }),
      [imp, debounced, month, clientId, card, mine, page],
    ),
    "Could not load the shipping plans.",
  );

  const sum = data.data?.summary;
  const cards: { key: Card; label: string; value?: number; icon: typeof Ship; tone: string }[] = [
    { key: "all", label: `All ${imp ? "imports" : "exports"}`, value: sum?.total, icon: Layers, tone: "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-400" },
    { key: "Completed", label: "Completed", value: sum?.completed, icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" },
    { key: "InProgress", label: "In progress", value: sum?.inProgress, icon: Timer, tone: "text-sky-600 bg-sky-50 dark:bg-sky-500/10" },
    { key: "Pending", label: "Pending", value: sum?.pending, icon: Clock, tone: "text-amber-600 bg-amber-50 dark:bg-amber-500/10" },
    { key: "Exception", label: "Exception", value: sum?.exception, icon: AlertTriangle, tone: "text-rose-600 bg-rose-50 dark:bg-rose-500/10" },
    { key: "notInvoiced", label: "Completed, not invoiced", value: sum?.notInvoiced, icon: Receipt, tone: "text-violet-600 bg-violet-50 dark:bg-violet-500/10" },
  ];

  const cols = columns(imp).filter((c) => expand || !c.extra);
  const rows = data.data?.items ?? [];
  const totalPages = data.data?.totalPages ?? 1;
  const sticky = (left: string) => (freeze ? `sticky ${left} z-[1] bg-surface group-hover:bg-subtle` : "");

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-fg">{imp ? "Import Plans" : "Export Plans"}</h2>
          <p className="text-sm text-fg-3">
            {imp ? "Every import shipment by ETA: arrival, permit, clearance and delivery." : "Every export shipment by ETD: booking, stuffing, clearance, departure and CO."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="segmented" role="group" aria-label="Direction">
            <button type="button" aria-pressed={imp} onClick={() => navigate(paths.plans("import"))}>
              Import
            </button>
            <button type="button" aria-pressed={!imp} onClick={() => navigate(paths.plans("export"))}>
              Export
            </button>
          </div>
          {canCreate && (
            <Link to={paths.newShipment(imp ? "import" : "export", clientId || undefined)} className="btn btn-primary">
              <Plus size={15} /> New shipment
            </Link>
          )}
        </div>
      </div>

      {/* Status cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setParam("status", c.key === "all" ? "" : c.key)}
            className={`card flex items-center gap-3 px-4 py-3 text-left transition-all hover:border-indigo-300 ${card === c.key ? "ring-2 ring-indigo-500/70" : ""}`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${c.tone}`}>
              <c.icon size={17} />
            </span>
            <span className="min-w-0">
              <span className="block text-xl font-bold leading-tight text-fg tabular-nums">{c.value ?? "–"}</span>
              <span className="block truncate text-xs text-fg-3">{c.label}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-56 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input
            className="input pl-9"
            placeholder="Search reference, client, invoice, HBL, container, declaration…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setParam("page", "");
            }}
          />
        </div>
        <input
          type="month"
          className="input w-40"
          aria-label="Month"
          title={imp ? "Month of ETA" : "Month of ETD"}
          value={month}
          onChange={(e) => setParam("month", e.target.value)}
        />
        {month && (
          <button type="button" className="btn-icon" aria-label="All months" onClick={() => setParam("month", "")}>
            <X size={14} />
          </button>
        )}
        <select className="input w-56" aria-label="Client" value={clientId} onChange={(e) => setParam("clientId", e.target.value)}>
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-1 text-xs text-fg-2">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Mine only
        </label>
        <div className="ml-auto flex gap-2">
          <button type="button" className={`btn btn-sm ${expand ? "btn-primary" : "btn-secondary"}`} onClick={() => setExpand(!expand)}>
            <ChevronsLeftRight size={13} /> {expand ? "Fewer columns" : "Expand all"}
          </button>
          <button type="button" className={`btn btn-sm ${freeze ? "btn-primary" : "btn-secondary"}`} onClick={() => setFreeze(!freeze)} title="Keep Reference and Client in view while scrolling">
            <Pin size={13} /> Freeze
          </button>
        </div>
      </div>

      {data.error && <Alert>{data.error}</Alert>}

      <div className="card overflow-hidden">
        {data.loading && !data.data ? (
          <div className="flex items-center justify-center gap-2 py-20 text-xs text-fg-3">
            <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading plans…
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Ship size={32} />} title={`No ${imp ? "import" : "export"} shipments here`}>
            {search || month || clientId || card !== "all" ? "Try another filter." : canCreate ? "Create the first one with New shipment." : ""}
          </EmptyState>
        ) : (
          <div className={`overflow-x-auto ${data.loading ? "opacity-60" : ""}`}>
            <table className="table whitespace-nowrap">
              <thead>
                <tr>
                  <th className={`${sticky("left-0")} w-36`}>Reference</th>
                  <th className={`${sticky("left-36")} min-w-48 ${freeze ? "border-r border-line" : ""}`}>Client</th>
                  {cols.map((c) => (
                    <th key={c.key} className={c.right ? "text-right" : undefined}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="group cursor-pointer hover:bg-subtle" onClick={() => navigate(paths.shipmentDetail(r.id))}>
                    <td className={`${sticky("left-0")} w-36`}>
                      <Link to={paths.shipmentDetail(r.id)} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400" onClick={(e) => e.stopPropagation()}>
                        {r.jobNo}
                      </Link>
                      <div className="text-[11px] text-fg-3">
                        {freightShort(r.freight).replace("By ", "")}
                        {r.freight !== "Air" && r.loadType !== "None" ? ` · ${r.loadType.toUpperCase()}` : ""}
                      </div>
                    </td>
                    <td className={`${sticky("left-36")} max-w-56 ${freeze ? "border-r border-line" : ""}`}>
                      <div className="truncate font-medium text-fg" title={r.clientName}>
                        {r.clientName}
                      </div>
                      {r.clientCode && <div className="text-[11px] text-fg-3">{r.clientCode}</div>}
                    </td>
                    {cols.map((c) => (
                      <td key={c.key} className={`${c.right ? "text-right tabular-nums" : ""} ${c.width ?? ""} ${c.width?.startsWith("max") ? "truncate" : ""}`}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-fg-3">
            <span>
              {data.data?.totalCount} shipments · page {page} of {totalPages}
            </span>
            <div className="flex gap-1">
              <button type="button" className="btn-icon h-8 w-8" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))} aria-label="Previous page">
                <ChevronLeft size={15} />
              </button>
              <button type="button" className="btn-icon h-8 w-8" disabled={page >= totalPages} onClick={() => setParam("page", String(page + 1))} aria-label="Next page">
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
