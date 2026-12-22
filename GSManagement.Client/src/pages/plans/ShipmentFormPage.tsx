import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  FileStack,
  FileText,
  History as HistoryIcon,
  LayoutDashboard,
  Loader2,
  Mail,
  MoreHorizontal,
  Package,
  Pencil,
  Receipt,
  Save,
  Ship,
  Ruler,
  Users,
  X,
} from "lucide-react";
import Alert from "../../components/ui/Alert";
import { useToast } from "../../context/ToastContext";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Modal from "../../components/ui/Modal";
import UploadDocumentsModal from "../../components/shipment/UploadDocumentsModal";
import RequestDocumentsModal from "../../components/shipment/RequestDocumentsModal";
import { Columns, Field, Label, Section, SelectField, Suggestions } from "../../components/plans/FormKit";
import ItemsSection from "../../components/plans/ItemsSection";
import ContainersSection from "../../components/plans/ContainersSection";
import DeclarationsSection from "../../components/plans/DeclarationsSection";
import ShipmentOverview from "../../components/plans/ShipmentOverview";
import ChargesModal from "../../components/plans/ChargesModal";
import { DocumentsList, HistoryList, SidePanel } from "../../components/plans/ShipmentFiles";
import { useAuth } from "../../context/AuthContext";
import { getErrorMessage } from "../../lib/api";
import { COUNTRIES } from "../../lib/countries";
import { fmtQty } from "../../lib/customs";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { emptyForm, fieldTab, fromDetail, lineTotals, stagesOf, toDto, type PlanForm } from "../../lib/planForm";
import { PlanFormContext, boxClass } from "../../lib/planFormContext";
import {
  CLEARANCE_LABEL,
  CLEARED_BY,
  CO_FORMS,
  CO_STATUSES,
  FREIGHT,
  INCOTERMS,
  MATERIALS,
  PERMIT_STATUSES,
  QUANTITY_UNITS,
  STATUS_LABEL,
  STATUS_TONE,
  TERMS,
  freightShort,
  termsShort,
  timeAgo,
} from "../../lib/shipment";
import { fetchClients } from "../../services/clientService";
import { fetchCustomsLookups } from "../../services/customsService";
import {
  cancelShipment,
  createShipment,
  fetchShipment,
  fetchSuggestions,
  removeShipmentDocument,
  updateShipment,
} from "../../services/shipmentService";
import type { CustomsPort } from "../../types/customs";
import type { DocumentType, ShipmentDetail, ShipmentDirection, ShipmentDocument, ShipmentSuggestions } from "../../types/shipment";

type Tab = "overview" | 0 | 1 | 2 | 3;

const NO_SUGGESTIONS: ShipmentSuggestions = { consignees: [], forwarders: [], shippers: [], brokers: [], materials: [], etdPorts: [] };

/** The four steps of a plan, as on the GS Shipping Plans. */
const stepTitles = (imp: boolean) =>
  imp
    ? ["Shipment Information", "Item, Costing & Forwarding", "Origin, Destination & Vessel", "Weights & Declaration"]
    : ["Shipment Information", "Cargo, Pricing & FOB", "Booking, Schedule & Vessel", "Customs Declaration"];

/**
 * The client is the consignee of an import and the shipper of an export. Puts its name there,
 * replacing only a blank or the name of the client chosen before, never one typed by hand.
 */
function withClientParty(f: PlanForm, clients: { id: number; name: string }[], clientId: string, direction: ShipmentDirection): PlanForm {
  const nameOf = (id: string) => clients.find((c) => String(c.id) === id)?.name ?? "";
  const before = nameOf(f.clientId).trim().toUpperCase();
  const mine = (v: string) => !v.trim() || v.trim().toUpperCase() === before;
  const [own, other] = direction === "Import" ? (["consigneeName", "shipperName"] as const) : (["shipperName", "consigneeName"] as const);
  const next = { ...f, clientId, direction };
  if (mine(f[own])) next[own] = nameOf(clientId);
  if (direction !== f.direction && mine(f[other])) next[other] = "";
  return next;
}

/**
 * One import or export shipping plan: an Overview of where it stands, then the four steps of
 * the plan. Stages and status follow from what is filled in. Saved plans open read-only
 * until Edit.
 */
export default function ShipmentFormPage() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const shipmentId = isNew ? 0 : Number(id);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { hasPermission } = useAuth();

  const [s, setS] = useState<ShipmentDetail | null>(null);
  const [form, setForm] = useState<PlanForm>(() =>
    emptyForm((params.get("direction") === "export" || params.get("direction") === "Export" ? "Export" : "Import") as ShipmentDirection, params.get("clientId") ?? ""),
  );
  const [tab, setTab] = useState<Tab>(isNew ? 0 : "overview");
  const [editing, setEditing] = useState(isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState<"documents" | "history" | null>(null);
  const [dialog, setDialog] = useState<
    | { kind: "upload"; type?: DocumentType | null; files?: File[] }
    | { kind: "request" | "cancel" | "discard" }
    | { kind: "remove"; doc: ShipmentDocument }
    | { kind: "charges"; id: number }
    | null
  >(null);
  const [cancelReason, setCancelReason] = useState("");
  const [ports, setPorts] = useState<CustomsPort[]>([]);
  const [sugg, setSugg] = useState<ShipmentSuggestions>(NO_SUGGESTIONS);
  const [clients, setClients] = useState<{ id: number; name: string; code?: string | null }[]>([]);
  const focusAfter = useRef<string | null>(null);

  const seeAllClients = hasPermission(Permission.ViewAllClients);
  const canOverride = hasPermission(Permission.ApproveShipment);
  const canSeeCharges = hasPermission(Permission.ViewAccounting) || hasPermission(Permission.BillShipment);

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      const d = await fetchShipment(shipmentId);
      setS(d);
      setForm(fromDetail(d));
      setLoadError(null);
    } catch (err) {
      setLoadError(getErrorMessage(err, "Could not load the shipment."));
    }
  }, [isNew, shipmentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open
    load();
  }, [load]);

  useEffect(() => {
    fetchCustomsLookups().then((l) => setPorts(l.ports), () => setPorts([]));
    fetchSuggestions().then(setSugg, () => setSugg(NO_SUGGESTIONS));
  }, []);

  useEffect(() => {
    if (!isNew) return;
    fetchClients({ scope: seeAllClients ? "all" : "mine", pageSize: 500 }).then(
      (r) => {
        const all = r.items.map((c) => ({ id: c.id, name: c.companyName, code: c.code }));
        setClients(all);
        // Opened for a client already chosen (from its page or the list filter).
        setForm((f) => (f.clientId ? withClientParty(f, all, f.clientId, f.direction) : f));
      },
      () => setClients([]),
    );
  }, [isNew, seeAllClients]);

  // After "Enter now": open the tab, then put the cursor in the field.
  useEffect(() => {
    const f = focusAfter.current;
    if (!f || tab === "overview") return;
    focusAfter.current = null;
    requestAnimationFrame(() => {
      const el = document.getElementById(`f-${f}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      (el as HTMLInputElement | null)?.focus({ preventScroll: true });
    });
  }, [tab, editing]);

  const imp = form.direction === "Import";
  const air = form.freight === "Air";
  const readOnly = !editing;
  const set = useCallback((patch: Partial<PlanForm>) => setForm((f) => ({ ...f, ...patch })), []);
  const ctx = useMemo(() => ({ form, set, readOnly }), [form, set, readOnly]);
  const totals = lineTotals(form);
  const dirty = useMemo(() => (s ? JSON.stringify(toDto(form)) !== JSON.stringify(toDto(fromDetail(s))) : true), [form, s]);
  const stored = useMemo(() => {
    const m = new Map<string, number>();
    s?.invoices.flatMap((i) => i.lines).forEach((l) => l.cdcItemId && m.set(String(l.cdcItemId), (m.get(String(l.cdcItemId)) ?? 0) + l.quantity));
    return m;
  }, [s]);
  const titles = stepTitles(imp);
  const stages = stagesOf(form);
  const canEdit = isNew || !!s?.canEdit;

  async function save() {
    if (busy) return;
    if (!form.clientId) {
      setTab(0);
      setError("Choose the client.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isNew) {
        const created = await createShipment(toDto(form));
        navigate(paths.shipmentDetail(created.id), { replace: true });
        return;
      }
      const next = await updateShipment(shipmentId, toDto(form));
      setS(next);
      setForm(fromDetail(next));
      setEditing(false);
      toast.success(`Saved. ${next.status === "Completed" ? "The shipment is completed." : `Now at ${next.stageLabel}.`}`);
    } catch (err) {
      const message = getErrorMessage(err, "Could not save the shipment.");
      setError(message);
      if (/cdc|balance|invoice/i.test(message)) setTab(1);
      else if (/declar/i.test(message)) setTab(3);
      else if (/container/i.test(message)) setTab(2);
    } finally {
      setBusy(false);
    }
  }

  // Ctrl+S saves while editing.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (editing) void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  const fix = (field: string) => {
    focusAfter.current = field;
    if (canEdit) setEditing(true);
    setTab(fieldTab(field, imp) as Tab);
  };

  async function cancelJob() {
    if (!s) return;
    setBusy(true);
    try {
      const next = await cancelShipment(s.id, cancelReason);
      setS(next);
      setForm(fromDetail(next));
      setDialog(null);
      toast.success("The shipment was cancelled.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not cancel the shipment."));
      setDialog(null);
    } finally {
      setBusy(false);
    }
  }

  async function removeDoc(doc: ShipmentDocument) {
    if (!s) return;
    setBusy(true);
    try {
      setS(await removeShipmentDocument(s.id, doc.id));
      setDialog(null);
      toast.success(`${doc.fileName} was removed.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove the file."));
      setDialog(null);
    } finally {
      setBusy(false);
    }
  }

  // A switch of direction or freight resets what no longer applies. The select has already put its
  // new value in the form, so the client and direction before it come from this render.
  const pickDirection = (d: string) => {
    const fresh = emptyForm(d as ShipmentDirection, form.clientId);
    setForm((f) => withClientParty({ ...f, direction: form.direction }, clients, f.clientId, d as ShipmentDirection));
    set({ material: form.material || fresh.material, quantityUnit: form.quantityUnit || fresh.quantityUnit });
  };
  const pickFreight = (f: string) => {
    if (f === "Air") set({ loadType: "None", containers: [] });
    else if (form.loadType === "None") set({ loadType: "Fcl" });
  };
  const pickClient = (v: string) => {
    setForm((f) => withClientParty({ ...f, clientId: form.clientId }, clients, v, f.direction));
  };

  if (loadError)
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <Alert>{loadError}</Alert>
        <Link to={paths.plans("import")} className="btn btn-secondary">
          Back to shipping plans
        </Link>
      </div>
    );
  if (!isNew && !s)
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-xs text-fg-3">
        <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading shipment…
      </div>
    );

  const clientName = s?.clientName ?? clients.find((c) => String(c.id) === form.clientId)?.name;
  const cancelled = s?.status === "Cancelled";
  const tabs: Tab[] = isNew ? [0, 1, 2, 3] : ["overview", 0, 1, 2, 3];
  const at = tabs.indexOf(tab);
  const nextTab = at < tabs.length - 1 ? tabs[at + 1] : null;
  const prevTab = at > 0 ? tabs[at - 1] : null;
  const stepDone = (i: number) => {
    // A step is ticked when none of the current gaps live on it.
    const gaps = stages.flatMap((x) => x.missing).filter((m) => fieldTab(m.field, imp) === i);
    return gaps.length === 0;
  };
  const list = (key: keyof ShipmentSuggestions) => `sg-${key}`;
  const options = <T extends { value: string; label: string }>(xs: T[]) => xs.map((x) => ({ value: x.value, label: x.label }));
  const plain = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));
  const autoQty = totals.ctns > 0;
  const autoCbm = totals.cbm > 0;
  const cargoSection = (
    <Section title="Cargo" icon={Package}>
      <SelectField
        name={imp ? "originCountry" : "destinationCountry"}
        label={imp ? "Origin Country" : "Destination Country"}
        placeholder="Select country"
        options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
      />
      <Field name="material" label={imp ? "Import Type" : "Export Type"} list="sg-material-all" />
    </Section>
  );
  // The whole shipment's packages and volume: with the items on imports (which fill them in), on
  // step 1 for exports (often known at booking, before there is an invoice).
  const totalsSection = (
    <Section title={imp ? "Shipment Totals" : "Quantity, Unit & CBM"} icon={Ruler} cols={3}>
      {autoQty ? (
        <div>
          <Label htmlFor="f-quantity">{imp ? "Total Packages" : "Quantity"}</Label>
          <input id="f-quantity" className={boxClass} value={fmtQty(totals.ctns)} disabled title={`From the invoice lines' ${imp ? "Pkgs" : "CTNS"}`} />
          <p className="mt-1 text-[11px] text-fg-3">Automatic, from the {imp ? "items" : "invoices"}</p>
        </div>
      ) : (
        <Field name="quantity" label={imp ? "Total Packages" : "Quantity"} type="number" />
      )}
      <SelectField name="quantityUnit" label={imp ? "Package Unit" : "Unit"} placeholder="Select" options={plain(QUANTITY_UNITS)} />
      {autoCbm ? (
        <div>
          <Label htmlFor="f-cbm">{imp ? "Total CBM" : "CBM"}</Label>
          <input id="f-cbm" className={boxClass} value={fmtQty(totals.cbm)} disabled />
          <p className="mt-1 text-[11px] text-fg-3">Automatic, from the {imp ? "items" : "invoices"}</p>
        </div>
      ) : (
        <Field name="cbm" label={imp ? "Total CBM" : "CBM"} type="number" />
      )}
    </Section>
  );

  return (
    <PlanFormContext.Provider value={ctx}>
      <div className="mx-auto max-w-[1400px] space-y-5 pb-24">
        {Object.entries(sugg).map(([k, v]) => (
          <Suggestions key={k} id={list(k as keyof ShipmentSuggestions)} values={v as string[]} />
        ))}
        <Suggestions id="sg-material-all" values={[...new Set([...MATERIALS, ...sugg.materials])]} />

        {/* Header */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <Link
              to={paths.plans(imp ? "import" : "export")}
              className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-fg-3 hover:text-indigo-600"
            >
              <ArrowLeft size={13} /> {imp ? "Import" : "Export"} Plans
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-2xl font-bold tracking-tight text-fg">{clientName || (isNew ? `New ${imp ? "import" : "export"} shipment` : "Shipment")}</h2>
              {s ? (
                <>
                  <span className={`status-tag ${STATUS_TONE[s.status]}`}>{STATUS_LABEL[s.status]}</span>
                  {!cancelled && <span className={`status-tag ${STATUS_TONE[s.clearanceStatus]}`}>{CLEARANCE_LABEL[s.clearanceStatus]}</span>}
                </>
              ) : (
                <span className="status-tag neutral">Draft</span>
              )}
              {editing && !isNew && <span className="status-tag pending">Editing</span>}
            </div>
            <p className="mt-1 text-xs text-fg-3">
              {[s?.jobNo ?? "Number given on save", imp ? "Import" : "Export", freightShort(form.freight), !air && termsShort(form.loadType), s && `updated ${timeAgo(s.updatedAt)}`]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isNew && (
              <div className="relative">
                <button type="button" className="btn-icon" aria-label="More actions" onClick={() => setMenu(!menu)}>
                  <MoreHorizontal size={17} />
                </button>
                {menu && (
                  <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-line bg-surface p-1 shadow-lg" onMouseLeave={() => setMenu(false)}>
                    {[
                      canEdit && !cancelled && {
                        icon: editing ? X : Pencil,
                        label: editing ? "Cancel edit" : "Edit",
                        run: () => (editing && dirty ? setDialog({ kind: "discard" }) : setEditing(!editing)),
                      },
                      { icon: FileStack, label: `Support documents (${s?.documents.length ?? 0})`, run: () => setPanel("documents") },
                      canEdit && !cancelled && { icon: Mail, label: "Request documents", run: () => setDialog({ kind: "request" }) },
                      { icon: HistoryIcon, label: "History", run: () => setPanel("history") },
                      s?.canCancel && !cancelled && { icon: Ban, label: "Cancel shipment", danger: true, run: () => setDialog({ kind: "cancel" }) },
                    ]
                      .filter((x): x is { icon: typeof Pencil; label: string; run: () => void; danger?: boolean } => !!x)
                      .map((x) => (
                        <button
                          key={x.label}
                          type="button"
                          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-subtle ${x.danger ? "text-rose-600" : "text-fg"}`}
                          onClick={() => {
                            setMenu(false);
                            x.run();
                          }}
                        >
                          <x.icon size={14} /> {x.label}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}
            {!isNew && !editing && canEdit && !cancelled && (
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
                <Pencil size={14} /> Edit
              </button>
            )}
            {editing && (
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy || (!isNew && !dirty)} title="Save (Ctrl+S)">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {isNew ? "Create shipment" : "Save"}
              </button>
            )}
          </div>
        </div>

        {error && <Alert>{error}</Alert>}
        {cancelled && <Alert tone="info">This shipment was cancelled. Its history keeps the reason.</Alert>}
        {s?.isException && !cancelled && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertTriangle size={14} /> Marked as an exception. Clear the switch on step 4 once it is resolved.
          </div>
        )}

        {/* Steps */}
        <div className="card overflow-hidden">
          <div className="flex overflow-x-auto border-b border-line" role="tablist">
            {tabs.map((t) => {
              const active = tab === t;
              const isOverview = t === "overview";
              return (
                <button
                  key={String(t)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t)}
                  className={`flex min-w-max flex-1 items-center gap-2.5 border-b-2 px-4 py-3.5 text-left transition-colors ${
                    active ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-500/5" : "border-transparent hover:bg-subtle/60"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      active
                        ? "bg-indigo-600 text-white"
                        : !isOverview && !isNew && stepDone(t as number)
                          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                          : "bg-subtle text-fg-3"
                    }`}
                  >
                    {isOverview ? <LayoutDashboard size={14} /> : !isNew && !active && stepDone(t as number) ? <Check size={13} strokeWidth={3} /> : (t as number) + 1}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-fg-3">{isOverview ? "Summary" : `Step ${(t as number) + 1}`}</span>
                    <span className={`block text-[13px] font-semibold ${active ? "text-indigo-700 dark:text-indigo-300" : "text-fg"}`}>
                      {isOverview ? "Overview" : titles[t as number]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-7">
            {tab === "overview" && s && (
              <ShipmentOverview
                detail={s}
                form={form}
                ports={ports}
                canEdit={canEdit && !cancelled}
                canSeeCharges={canSeeCharges}
                onFix={fix}
                onDocs={() => setPanel("documents")}
                onSchedule={() => setTab(2)}
                onCharges={(id) => setDialog({ kind: "charges", id })}
              />
            )}

            {/* Step 1 */}
            {tab === 0 && (
              <div className="space-y-9">
                <Columns>
                  <Section title="General Information" icon={Building2}>
                    <div>
                      <Label htmlFor="f-jobNo">Shipment Number</Label>
                      <input id="f-jobNo" className={`${boxClass} font-mono`} value={s?.jobNo ?? ""} placeholder="Given on save" disabled />
                    </div>
                    {isNew ? (
                      <SelectField
                        name="clientId"
                        label="Client"
                        placeholder="Select client"
                        options={clients.map((c) => ({ value: String(c.id), label: c.code ? `${c.name} (${c.code})` : c.name }))}
                        onPick={pickClient}
                      />
                    ) : (
                      <div>
                        <Label htmlFor="f-clientId">Client</Label>
                        <input id="f-clientId" className={boxClass} value={s?.clientName ?? ""} disabled />
                      </div>
                    )}
                    <SelectField
                      name="direction"
                      label="Shipment Type"
                      options={[
                        { value: "Import", label: "Import" },
                        { value: "Export", label: "Export" },
                      ]}
                      disabled={!isNew}
                      onPick={pickDirection}
                    />
                    <SelectField name="freight" label="Freight Method" options={options(FREIGHT)} onPick={pickFreight} />
                    <SelectField
                      name="loadType"
                      label="Shipping Terms"
                      options={air ? [{ value: "None", label: "Not applicable (air)" }] : options(TERMS)}
                      disabled={air}
                    />
                    <SelectField name="incoterm" label="Incoterms" placeholder="Select" options={INCOTERMS.map(([v, l]) => ({ value: v, label: `${v} · ${l}` }))} />
                    <Field name="receivedDocumentDate" label="Received Document Date" type="date" />
                    <SelectField name="clearedBy" label="Cleared by" options={options(CLEARED_BY)} />
                    {!isNew && s && s.operators.length > 0 && (
                      <SelectField
                        name="ownerId"
                        label="Operator"
                        placeholder="No operator"
                        options={s.operators.map((u) => ({ value: String(u.id), label: u.userName }))}
                        span={2}
                      />
                    )}
                  </Section>

                  <div className="space-y-9">
                    <Section title="Parties" icon={Users}>
                      <Field name="shipperName" label="Shipper" list={list("shippers")} upper hint={!imp ? "Usually the client (the factory)." : undefined} />
                      <Field name="consigneeName" label="Consignee" list={list("consignees")} upper hint={imp ? "Usually the client (the factory)." : undefined} />
                      <Field name="forwarderName" label="Forwarder" list={list("forwarders")} upper />
                      <Field name="brokerName" label="Customs Broker" list={list("brokers")} upper />
                    </Section>
                    {imp && cargoSection}
                  </div>
                </Columns>

                {!imp && (
                  <Columns>
                    {cargoSection}
                    {totalsSection}
                  </Columns>
                )}
              </div>
            )}

            {/* Step 2 */}
            {tab === 1 && (
              <div id="f-invoices" tabIndex={-1} className="space-y-9 outline-none">
                {!form.clientId ? (
                  <Alert tone="info">Choose the client on step 1 first.</Alert>
                ) : (
                  <ItemsSection stored={stored} canOverride={canOverride} />
                )}
                {imp && form.clientId && totalsSection}
              </div>
            )}

            {/* Step 3 */}
            {tab === 2 &&
              (imp ? (
                <div className="space-y-9">
                  <Columns>
                    <Section title="Schedule" icon={CalendarClock} cols={3}>
                      <Field name="eta" label="ETA" type="date" />
                      <Field name="ata" label="ATA" type="date" />
                      <Field name="arriveFty" label="Arrive FTY" type="date" />
                    </Section>
                    <Section title={air ? "Flight" : "Vessel"} icon={Ship}>
                      {air ? (
                        <Field name="flightNo" label="Flight No." upper span={2} />
                      ) : (
                        <>
                          <Field name="vessel" label="Vessel Name" upper />
                          <Field name="voyageNo" label="Voyage No." upper />
                        </>
                      )}
                    </Section>
                  </Columns>
                  <Columns>
                    <Section title={air ? "Air Waybill & DO" : "Bill of Lading & DO"} icon={FileText}>
                      <Field name="hblNo" label={air ? "HAWB No." : "HBL No."} upper />
                      {air && <Field name="bookingNo" label="MAWB No." upper />}
                      <Field name="hblDate" label={air ? "HAWB Date" : "HBL Date"} type="date" />
                      <Field name="doDate" label="DO Date" type="date" />
                    </Section>
                    <Section title="Permit & Authorization" icon={BadgeCheck}>
                      <SelectField name="permitStatus" label="Permit Status" placeholder="Not submitted" options={options(PERMIT_STATUSES)} />
                      <Field name="authorizeDate" label="Authorize Date" type="date" />
                    </Section>
                  </Columns>
                  {!air && <ContainersSection />}
                </div>
              ) : (
                <div className="space-y-9">
                  <Columns>
                    <Section title="Schedule" icon={CalendarClock}>
                      <Field name="etd" label="ETD" type="date" />
                      <Field name="atd" label="ATD" type="date" />
                      <Field name="eta" label="ETA (Destination)" type="date" />
                      <Field name="crd" label="CRD" type="date" />
                      {air ? (
                        <>
                          <Field name="airCutoffAt" label="Air Cut-off" type="datetime-local" />
                          <Field name="checkInDate" label="Check-in Date" type="date" />
                        </>
                      ) : (
                        <>
                          <Field name="cyCutoffAt" label="CY Cut-off" type="datetime-local" />
                          <Field name="siCutoffAt" label="SI Cut-off" type="datetime-local" />
                          <Field name="vgmCutoffAt" label="VGM Cut-off" type="datetime-local" />
                          <Field name="stuffingDate" label="Stuffing Date" type="date" />
                        </>
                      )}
                    </Section>
                    <div className="space-y-9">
                      <Section title={air ? "Flight" : "Vessel"} icon={Ship}>
                        {air ? (
                          <Field name="flightNo" label="Flight No." upper />
                        ) : (
                          <>
                            <Field name="vessel" label="Vessel Name" upper />
                            <Field name="voyageNo" label="Voyage No." upper />
                          </>
                        )}
                        <Field name="etdPort" label="Port of Loading" list={list("etdPorts")} upper />
                      </Section>
                      <Section title="Booking" icon={FileText}>
                        <Field name="bookingNo" label={air ? "MAWB No." : "Booking / SO No."} upper />
                        <Field name="hblNo" label={air ? "HAWB No." : "HBL No."} upper />
                        <Field name="hblDate" label={air ? "HAWB Date" : "BL Date"} type="date" />
                      </Section>
                    </div>
                  </Columns>
                  <Columns>
                    {!air ? <ContainersSection /> : <div className="hidden xl:block" />}
                    <Section title="Certificate of Origin" icon={BadgeCheck} cols={3}>
                      <SelectField name="coForm" label="CO Form" placeholder="—" options={plain(CO_FORMS)} />
                      <SelectField name="coStatus" label="CO Status" placeholder="—" options={plain(CO_STATUSES)} />
                      <Field name="coNumber" label="CO Number" upper />
                    </Section>
                  </Columns>
                </div>
              ))}

            {/* Step 4 */}
            {tab === 3 && (
              <div className="space-y-9">
                <Columns>
                  <DeclarationsSection
                    ports={ports}
                    saved={s?.declarations ?? []}
                    onCharges={s && canSeeCharges ? (id) => setDialog({ kind: "charges", id }) : undefined}
                  />
                  <div className="space-y-9">
                    <Section title={imp ? "Invoice / THC" : "Invoice Charge (THC)"} icon={Receipt} cols={3}>
                      <Field name="thcHblNo" label="Invoice / THC No." upper />
                      <Field name="thcHblDate" label="Date" type="date" />
                      <Field name="thcHblAmount" label="Amount (USD)" type="number" />
                    </Section>
                    <Section title="Remark" icon={FileText} cols={1}>
                      <div>
                        <Label htmlFor="f-notes">Remark</Label>
                        <textarea
                          id="f-notes"
                          rows={4}
                          className={boxClass}
                          value={form.notes}
                          onChange={(e) => set({ notes: e.target.value })}
                          disabled={readOnly}
                        />
                      </div>
                    </Section>
                    <Section title="Shipment Status" icon={LayoutDashboard}>
                      <div className="tile">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-fg-3">Status</div>
                        <div className="mt-1">
                          <span className={`status-tag ${STATUS_TONE[form.isException ? "Exception" : s?.status ?? "Pending"]}`}>
                            {STATUS_LABEL[form.isException ? "Exception" : s?.status ?? "Pending"]}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-fg-3">Set automatically from the dates and declarations.</p>
                      </div>
                      <div className="tile">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-fg-3">Clearance</div>
                        <div className="mt-1">
                          {(() => {
                            const c = form.isException ? "Exception" : stages.find((x) => x.key === "CLEARANCE")?.complete ? "Cleared" : "Pending";
                            return <span className={`status-tag ${STATUS_TONE[c]}`}>{CLEARANCE_LABEL[c]}</span>;
                          })()}
                        </div>
                        <p className="mt-1.5 text-[11px] text-fg-3">Cleared once a declaration has its no. and date.</p>
                      </div>
                      <label className={`col-span-full flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 ${readOnly ? "" : "cursor-pointer"}`}>
                        <span>
                          <span className="block text-[13px] font-semibold text-fg">Exception</span>
                          <span className="text-xs text-fg-3">A problem holds this shipment (inspection, missing paper, damage…).</span>
                        </span>
                        <input
                          type="checkbox"
                          className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-line-strong transition-colors before:block before:h-4 before:w-4 before:translate-x-0.5 before:rounded-full before:bg-white before:transition-transform checked:bg-rose-500 checked:before:translate-x-[18px] disabled:cursor-default"
                          checked={form.isException}
                          onChange={(e) => set({ isException: e.target.checked })}
                          disabled={readOnly}
                        />
                      </label>
                    </Section>
                  </div>
                </Columns>
              </div>
            )}
          </div>

          {/* Footer navigation */}
          <div className="flex items-center justify-between gap-3 border-t border-line bg-inset px-5 py-3">
            <button type="button" className="btn btn-ghost" disabled={prevTab === null} onClick={() => prevTab !== null && setTab(prevTab)}>
              <ArrowLeft size={14} /> Back
            </button>
            <span className="text-xs text-fg-3">
              {tab === "overview" ? "Overview" : `Step ${(tab as number) + 1} of 4`}
              {editing ? " · Ctrl+S saves" : ""}
            </span>
            {nextTab !== null ? (
              <button type="button" className="btn btn-secondary" onClick={() => setTab(nextTab)}>
                Next <ArrowRight size={14} />
              </button>
            ) : editing ? (
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy || (!isNew && !dirty)}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {isNew ? "Create shipment" : "Save"}
              </button>
            ) : (
              <span />
            )}
          </div>
        </div>
      </div>

      {/* Panels & dialogs */}
      {panel === "documents" && s && (
        <SidePanel title="Support documents" sub={`${s.documents.length} file${s.documents.length === 1 ? "" : "s"} · shared with accounting`} onClose={() => setPanel(null)}>
          <DocumentsList
            s={s}
            onUpload={(files) => setDialog({ kind: "upload", files })}
            onRequest={() => setDialog({ kind: "request" })}
            onRemove={(doc) => setDialog({ kind: "remove", doc })}
          />
        </SidePanel>
      )}
      {panel === "history" && s && (
        <SidePanel title="History" sub="Every change on this shipment, newest first" onClose={() => setPanel(null)}>
          <HistoryList s={s} />
        </SidePanel>
      )}
      {dialog?.kind === "upload" && s && (
        <UploadDocumentsModal
          shipment={s}
          initialType={dialog.type}
          initialFiles={dialog.files}
          onClose={() => setDialog(null)}
          onDone={(next) => {
            setS(next);
            setDialog(null);
            toast.success("Files added.");
          }}
        />
      )}
      {dialog?.kind === "request" && s && (
        <RequestDocumentsModal
          shipment={s}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null);
            toast.success(message);
          }}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title="Remove this file?"
          message={`${dialog.doc.fileName} is removed from the shipment. It stays listed in the history.`}
          confirmLabel="Remove"
          busyLabel="Removing…"
          busy={busy}
          onConfirm={() => removeDoc(dialog.doc)}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "discard" && s && (
        <ConfirmDialog
          title="Discard your changes?"
          message="The plan goes back to how it was last saved."
          confirmLabel="Discard"
          busyLabel="…"
          busy={false}
          onConfirm={() => {
            setForm(fromDetail(s));
            setEditing(false);
            setDialog(null);
            setError(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "charges" && s && (
        <ChargesModal shipmentId={s.id} declarationId={dialog.id} onClose={() => setDialog(null)} onChanged={() => void fetchShipment(s.id).then(setS, () => undefined)} />
      )}
      {dialog?.kind === "cancel" && s && (
        <Modal
          title={`Cancel ${s.jobNo}?`}
          description="The shipment leaves the plans and everyone's queue. Its files and history stay."
          onClose={() => setDialog(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} disabled={busy}>
                Keep it
              </button>
              <button type="button" className="btn btn-danger" onClick={cancelJob} disabled={busy || !cancelReason.trim()}>
                {busy && <Loader2 size={14} className="animate-spin" />} Cancel shipment
              </button>
            </>
          }
        >
          <label className="label" htmlFor="cx-reason">
            Reason
          </label>
          <textarea
            id="cx-reason"
            className="input"
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. The client moved the order to next month"
          />
        </Modal>
      )}
    </PlanFormContext.Provider>
  );
}
