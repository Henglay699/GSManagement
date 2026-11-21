import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Download, Loader2, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import Alert from "../ui/Alert";
import ConfirmDialog from "../ui/ConfirmDialog";
import EmptyState from "../ui/EmptyState";
import Modal from "../ui/Modal";
import { useAsync } from "../../hooks/useAsync";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { CDC_CATEGORIES, CONDITION_LABEL, CONDITION_TONE, cdcCategoryLabel, fmtDate, fmtQty } from "../../lib/customs";
import { deleteCdcItem, exportCdc, fetchCdc, fetchCdcItem, importCdc, saveCdcItem } from "../../services/customsService";
import type { CdcCategory, CdcCondition, CdcImportResult, CdcItem, CdcItemDetail, SaveCdcItem } from "../../types/customs";

type Filter = "all" | CdcCondition;

const blank = (lineNo: number, category: CdcCategory = "RawMaterial"): Record<keyof SaveCdcItem, string | boolean> => ({
  lineNo: String(lineNo), declareRef: "", category, name: "", newOrUsed: "", unit: "PCS", approvedQty: "", unitPrice: "",
  remarks: "", openingImportedQty: "0", isActive: true,
});

/** A client's CDC master list: what it may import duty-free and what is left. */
export default function CdcPanel({ clientId }: { clientId: number }) {
  const list = useAsync(useCallback(() => fetchCdc(clientId), [clientId]), "Could not load the master list.");
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<CdcCategory | "">("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState<
    | { kind: "edit"; item: CdcItem | null }
    | { kind: "detail"; detail: CdcItemDetail | null; id: number }
    | { kind: "import" }
    | { kind: "delete"; item: CdcItem }
    | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const data = list.data;
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (i) =>
        (showInactive || i.isActive) &&
        (filter === "all" || i.condition === filter) &&
        (!category || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q) || i.declareRef.toLowerCase().includes(q)),
    );
  }, [data, filter, category, search, showInactive]);

  if (list.error && !data) return <Alert>{list.error}</Alert>;
  if (!data)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-xs text-fg-3">
        <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading master list…
      </div>
    );

  const active = data.items.filter((i) => i.isActive);
  const done = (message: string) => {
    setDialog(null);
    setNotice(message);
    void list.reload();
  };

  return (
    <div className="space-y-4">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["all", "Items", active.length, data.cdcNo ? `${data.cdcNo}` : "No CDC number on the client", undefined],
            ["OK", "OK", active.filter((i) => i.condition === "OK").length, "Half or more left", "success"],
            ["CHECK", "Under 50%", data.checkCount, "Plan an amendment", "warning"],
            ["OVER", "Over-imported", data.overCount, "Imported more than approved", "danger"],
          ] as [Filter, string, number, string, string | undefined][]
        ).map(([f, label, value, hint, tone]) => (
          <button key={f} className="tile clickable" data-tone={tone} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            <span className="tile-label">{label}</span>
            <span className="tile-value">{value}</span>
            <span className="tile-hint">{f === "all" && data.cdcValidUntil ? `Valid until ${fmtDate(data.cdcValidUntil)}` : hint}</span>
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
              <input className="input w-64 pl-8" placeholder="Search item or Declare ref" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value as CdcCategory | "")}>
              <option value="">All categories</option>
              {CDC_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.roman}. {c.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-fg-2">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary" onClick={() => exportCdc(clientId).catch((e) => setError(getErrorMessage(e, "Could not export.")))}>
              <Download size={14} /> Export Excel
            </button>
            {data.canEdit && (
              <>
                <button className="btn btn-secondary" onClick={() => setDialog({ kind: "import" })}>
                  <Upload size={14} /> Import Excel
                </button>
                <button className="btn btn-primary" onClick={() => setDialog({ kind: "edit", item: null })}>
                  <Plus size={14} /> Add item
                </button>
              </>
            )}
          </div>
        </div>

        {data.items.length === 0 ? (
          <EmptyState icon={<ClipboardList size={32} />} title="No master list yet">
            Import the client's CDC master list from Excel (category headings, then No, Name … Declare in column O), or add items one by one.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing matches these filters" />
        ) : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Declare</th>
                  <th>Item</th>
                  <th>Unit</th>
                  <th className="num">Approved</th>
                  <th className="num">Imported</th>
                  <th className="num">Balance</th>
                  <th className="w-40">Left</th>
                  <th>Condition</th>
                  {data.canEdit && <th className="w-16" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => {
                  const pct = Math.max(0, Math.min(100, i.balancePercent));
                  return (
                    <tr key={i.id} className={`cursor-pointer ${i.isActive ? "" : "opacity-50"}`} onClick={() => openDetail(i.id)}>
                      <td className="font-mono text-fg">{i.declareRef}</td>
                      <td className="max-w-80 whitespace-normal">
                        <div className="font-medium text-fg">{i.name}</div>
                        <div className="text-[11px] text-fg-3">
                          {cdcCategoryLabel(i.category)}
                          {i.newOrUsed ? ` · ${i.newOrUsed}` : ""}
                          {i.usageCount ? ` · ${i.usageCount} invoice line${i.usageCount === 1 ? "" : "s"}` : ""}
                        </div>
                      </td>
                      <td>{i.unit}</td>
                      <td className="num">{fmtQty(i.approvedQty)}</td>
                      <td className="num">{fmtQty(i.importedQty)}</td>
                      <td className={`num font-semibold ${i.balance < 0 ? "text-rose-600" : "text-fg"}`}>{fmtQty(i.balance)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-subtle">
                            <div
                              className={`h-full rounded-full ${i.condition === "OK" ? "bg-emerald-500" : i.condition === "CHECK" ? "bg-amber-500" : "bg-rose-500"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] tabular-nums text-fg-3">{i.balancePercent.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td>
                        <span className={`status-tag ${CONDITION_TONE[i.condition]}`}>{CONDITION_LABEL[i.condition]}</span>
                      </td>
                      {data.canEdit && (
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="flex gap-1">
                            <button className="btn-ghost rounded-lg p-1.5" aria-label="Edit" onClick={() => setDialog({ kind: "edit", item: i })}>
                              <Pencil size={13} />
                            </button>
                            {i.usageCount === 0 && (
                              <button className="btn-ghost rounded-lg p-1.5 text-rose-600" aria-label="Delete" onClick={() => setDialog({ kind: "delete", item: i })}>
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dialog?.kind === "edit" && (
        <ItemModal
          clientId={clientId}
          item={dialog.item}
          nextLineNo={Math.max(0, ...data.items.map((i) => i.lineNo)) + 1}
          onClose={() => setDialog(null)}
          onSaved={(i) => done(`${i.declareRef} saved.`)}
        />
      )}
      {dialog?.kind === "detail" && <DetailModal detail={dialog.detail} onClose={() => setDialog(null)} />}
      {dialog?.kind === "import" && <ImportModal clientId={clientId} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${dialog.item.declareRef}?`}
          message={`${dialog.item.name} comes off the master list.`}
          confirmLabel="Delete"
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await deleteCdcItem(dialog.item.id);
              done(`${dialog.item.declareRef} deleted.`);
            } catch (err) {
              setError(getErrorMessage(err, "Could not delete the item."));
              setDialog(null);
            }
          }}
        />
      )}
    </div>
  );

  async function openDetail(id: number) {
    setDialog({ kind: "detail", detail: null, id });
    try {
      const detail = await fetchCdcItem(id);
      setDialog((d) => (d?.kind === "detail" && d.id === id ? { ...d, detail } : d));
    } catch (err) {
      setError(getErrorMessage(err, "Could not load the item."));
      setDialog(null);
    }
  }
}

function ItemModal({
  clientId,
  item,
  nextLineNo,
  onClose,
  onSaved,
}: {
  clientId: number;
  item: CdcItem | null;
  nextLineNo: number;
  onClose: () => void;
  onSaved: (item: CdcItem) => void;
}) {
  const [f, setF] = useState(() =>
    item
      ? {
          lineNo: String(item.lineNo), declareRef: item.declareRef, category: item.category, name: item.name, newOrUsed: item.newOrUsed ?? "",
          unit: item.unit, approvedQty: String(item.approvedQty), unitPrice: String(item.unitPrice), remarks: item.remarks ?? "",
          openingImportedQty: String(item.openingImportedQty), isActive: item.isActive,
        }
      : blank(nextLineNo),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await saveCdcItem(clientId, item?.id ?? null, {
          lineNo: Number(f.lineNo) || 0, declareRef: String(f.declareRef), category: f.category as CdcCategory, name: String(f.name),
          newOrUsed: String(f.newOrUsed) || null, unit: String(f.unit), approvedQty: Number(f.approvedQty) || 0, unitPrice: Number(f.unitPrice) || 0,
          remarks: String(f.remarks) || null, openingImportedQty: Number(f.openingImportedQty) || 0, isActive: !!f.isActive,
        }),
      );
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the item."));
    } finally {
      setBusy(false);
    }
  }

  const input = (k: keyof typeof f, label: string, type = "text", span = false) => (
    <div className={span ? "col-span-2" : undefined}>
      <label className="label">{label}</label>
      <input className="input" type={type} step="any" min={type === "number" ? 0 : undefined} value={String(f[k])} onChange={set(k)} />
    </div>
  );

  return (
    <Modal
      title={item ? `Edit ${item.declareRef}` : "Add master-list item"}
      onClose={onClose}
      width="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy || !String(f.declareRef).trim() || !String(f.name).trim()} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {error && (
          <div className="col-span-full">
            <Alert>{error}</Alert>
          </div>
        )}
        {input("declareRef", "Declare ref")}
        {input("lineNo", "No.", "number")}
        <div className="col-span-2">
          <label className="label">Category</label>
          <select className="input" value={String(f.category)} onChange={set("category")}>
            {CDC_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.roman}. {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-full">{input("name", "Name")}</div>
        {input("unit", "Unit")}
        {input("newOrUsed", "New / used")}
        {input("approvedQty", "Approved qty", "number")}
        {input("unitPrice", "Unit price (USD)", "number")}
        {input("openingImportedQty", "Imported before this system", "number", true)}
        {input("remarks", "Remarks", "text", true)}
        {item && (
          <label className="col-span-full flex items-center gap-2 text-xs text-fg-2">
            <input type="checkbox" checked={!!f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />
            Active (inactive items can't be put on new invoices)
          </label>
        )}
      </div>
    </Modal>
  );
}

function DetailModal({ detail, onClose }: { detail: CdcItemDetail | null; onClose: () => void }) {
  const i = detail?.item;
  return (
    <Modal title={i ? `${i.declareRef} · ${i.name}` : "Loading…"} onClose={onClose} width="lg">
      {!detail || !i ? (
        <div className="flex justify-center py-8">
          <Loader2 size={18} className="animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Approved", `${fmtQty(i.approvedQty)} ${i.unit}`],
              ["Before this system", fmtQty(i.openingImportedQty)],
              ["Imported", fmtQty(i.importedQty)],
              ["Balance", `${fmtQty(i.balance)} (${i.balancePercent.toFixed(1)}%)`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line p-3">
                <div className="text-[11px] text-fg-3">{k}</div>
                <div className="text-sm font-semibold text-fg">{v}</div>
              </div>
            ))}
          </div>
          {detail.usage.length === 0 ? (
            <p className="text-center text-xs text-fg-3">Not on any invoice yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th className="num">Qty</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {detail.usage.map((u, k) => (
                  <tr key={k} className={u.cancelled ? "opacity-50" : undefined}>
                    <td>
                      <Link to={paths.shipmentDetail(u.shipmentId)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                        {u.jobNo}
                      </Link>
                    </td>
                    <td>{u.invoiceNo}</td>
                    <td>{u.invoiceDate ?? "—"}</td>
                    <td className="num">{fmtQty(u.quantity)}</td>
                    <td className="text-fg-3">{u.cancelled ? "Job cancelled — not counted" : u.overrideReason ? `Over-import approved: ${u.overrideReason}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </Modal>
  );
}

function ImportModal({ clientId, onClose, onDone }: { clientId: number; onClose: () => void; onDone: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [updateOpening, setUpdateOpening] = useState(false);
  const [preview, setPreview] = useState<CdcImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const r = await importCdc(clientId, file, dryRun, updateOpening);
      if (dryRun) setPreview(r);
      else onDone(`Master list imported: ${r.added} added, ${r.updated} updated, ${r.unchanged} unchanged.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not read the workbook."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Import master list from Excel"
      description="Items are matched on the Declare reference (column O). Nothing is saved until you confirm."
      onClose={onClose}
      width="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          {preview ? (
            <button className="btn btn-primary" disabled={busy || preview.added + preview.updated === 0} onClick={() => run(false)}>
              {busy ? "Importing…" : `Import ${preview.added + preview.updated} changes`}
            </button>
          ) : (
            <button className="btn btn-primary" disabled={busy || !file} onClick={() => run(true)}>
              {busy ? "Reading…" : "Preview"}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        <input
          type="file"
          accept=".xlsx"
          className="block w-full text-xs text-fg-2 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreview(null);
          }}
        />
        <label className="flex items-center gap-2 text-xs text-fg-2">
          <input type="checkbox" checked={updateOpening} onChange={(e) => { setUpdateOpening(e.target.checked); setPreview(null); }} />
          Also take the sheet's "Imported qty" for existing items (only when switching over from the spreadsheet)
        </label>
        {preview && (
          <>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="status-tag paid">{preview.added} new</span>
              <span className="status-tag progress">{preview.updated} changed</span>
              <span className="status-tag neutral">{preview.unchanged} unchanged</span>
            </div>
            {preview.problems.length > 0 && (
              <Alert tone="info">
                {preview.problems.slice(0, 6).map((p) => (
                  <div key={p}>{p}</div>
                ))}
                {preview.problems.length > 6 && <div>…and {preview.problems.length - 6} more</div>}
              </Alert>
            )}
            <div className="max-h-72 overflow-auto rounded-xl border border-line">
              <table className="table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Declare</th>
                    <th>Item</th>
                    <th className="num">Approved</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.filter((r) => r.action !== "Unchanged").slice(0, 300).map((r) => (
                    <tr key={r.sheetRow}>
                      <td className="text-fg-3">{r.sheetRow}</td>
                      <td className="font-mono">{r.declareRef}</td>
                      <td className="max-w-72 truncate">{r.name}</td>
                      <td className="num">
                        {fmtQty(r.approvedQty)} {r.unit}
                      </td>
                      <td>
                        <span className={`status-tag ${r.action === "Add" ? "paid" : "progress"}`}>{r.action}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
