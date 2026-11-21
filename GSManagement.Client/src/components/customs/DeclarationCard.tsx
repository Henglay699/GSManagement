import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileCheck2, Lock, MoreHorizontal, Pencil, Plus, Printer, Save, Trash2 } from "lucide-react";
import Alert from "../ui/Alert";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { CATEGORIES, DOC_LABEL, fmtDate, fmtMoney, isBilled, lineAmount, round2 } from "../../lib/customs";
import { issueDeclaration, saveCharges } from "../../services/customsService";
import type { ChargeCategory, Declaration, SaveCharge, ShipmentCustoms } from "../../types/customs";

let seq = 0;
interface Row {
  key: string;
  category: ChargeCategory;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  mark: string;
  locked: boolean;
}

const toRows = (d: Declaration): Row[] =>
  d.charges.map((c) => ({
    key: `c${++seq}`, category: c.category, description: c.description, quantity: String(c.quantity), unit: c.unit ?? "",
    unitPrice: String(c.unitPrice), mark: c.mark ?? "", locked: c.locked,
  }));
const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
const toBody = (rows: Row[]): SaveCharge[] =>
  rows
    .filter((r) => r.description.trim())
    .map((r) => ({ category: r.category, description: r.description.trim(), quantity: num(r.quantity), unit: r.unit || null, unitPrice: num(r.unitPrice), mark: r.mark || null }));

// Usual line names on GS's record summaries, offered as suggestions.
const SUGGESTIONS = [
  "IMPORT PROCESSING FEE", "EXPORT PROCESSING FEE", "THC FEE", "HBL FEE", "CUSTOMS PROCESSING FEE", "LOLO AT PORT",
  "LOLO EMPTY CONTAINER", "WAREHOUSE / STORAGE FEE", "TRUCKING FEE", "INCREASE TRUCKING FEE", "EXTRA TRUCKING FEE", "HANDLING FEE",
  "PERMIT FEE", "EXPRESS PERMIT FEE", "SERVICE TAXATION", "DOCUMENT FEE", "MISSING INSURANCE", "FUEL SURCHARGE",
  "RETURN EMPTY CONTAINER", "RED SIGNAL", "TRUCK STAND FEE", "OVER WEIGHT", "ADDITIONAL DECLARATION", "OT DOCUMENT", "SCAN FEE",
  "TRUCKING TO SECOND PLACE", "CLEAR FEE",
];

/**
 * One customs declaration: its accounting facts, its charge sheet (what is billed to the client
 * and what it cost us), the figures they make, and the documents issued from it.
 */
export default function DeclarationCard({
  d,
  data,
  vatPercent,
  canSeeDocuments,
  onChanged,
  onEdit,
  onDelete,
}: {
  d: Declaration;
  data: ShipmentCustoms;
  vatPercent: number;
  canSeeDocuments: boolean;
  onChanged: (next: ShipmentCustoms | null, message: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => toRows(d));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset after a save
  useEffect(() => setRows(toRows(d)), [d]);

  const dirty = JSON.stringify(toBody(rows)) !== JSON.stringify(toBody(toRows(d)));
  const editable = d.canEdit;

  // Live figures while editing (the API recomputes them on save).
  const sum = (c: ChargeCategory) => rows.filter((r) => r.category === c).reduce((a, r) => a + lineAmount(num(r.quantity), num(r.unitPrice)), 0);
  const issued = d.documents.filter((x) => x.status === "Issued");
  const invDoc = issued.find((x) => x.type === "TaxInvoice");
  const service = sum("Service");
  const vat = invDoc && !dirty ? d.totals.vat : rows.filter((r) => r.category === "Service").reduce((a, r) => a + round2((lineAmount(num(r.quantity), num(r.unitPrice)) * vatPercent) / 100), 0);
  const revenue = service + sum("Reimbursement") + sum("DebitNote");
  const costs = sum("BrokerFee") + sum("Thc") + sum("OtherCost") + d.commission;
  const profit = revenue - costs;

  const set = (k: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const add = (category: ChargeCategory) =>
    setRows((rs) => [...rs, { key: `c${++seq}`, category, description: "", quantity: "1", unit: "", unitPrice: "", mark: category === "Reimbursement" ? "Receipt" : "", locked: false }]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onChanged(await saveCharges(d.id, toBody(rows)), `Charges for ${d.declarationNo} saved.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the charges."));
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    setBusy(true);
    setError(null);
    try {
      const r = await issueDeclaration(d.id);
      onChanged(null, `Issued ${r.docNos.join(", ")}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not issue the documents."));
    } finally {
      setBusy(false);
    }
  }

  const group = (billed: boolean) => {
    const list = rows.filter((r) => isBilled(r.category) === billed);
    const cats = CATEGORIES.filter((c) => c.billed === billed);
    return (
      <div>
        <div className="flex items-center justify-between px-5 pb-1.5 pt-4">
          <span className="section-label">{billed ? "Billed to the client" : "Our costs"}</span>
          <span className="text-[11px] text-fg-3">
            {billed ? `${fmtMoney(revenue)} before VAT` : `${fmtMoney(costs - d.commission)} + CM ${fmtMoney(d.commission)}`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th className="w-44">{billed ? "Goes on" : "Cost"}</th>
                <th>Description</th>
                <th className="w-20 text-right">Qty</th>
                <th className="w-28 text-right">Unit price</th>
                <th className="w-28 text-right">Amount</th>
                {billed && <th className="w-32">Mark</th>}
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr>
                  <td colSpan={billed ? 7 : 6} className="text-center text-fg-3">
                    {billed ? "Nothing to bill yet." : "No costs entered."}
                  </td>
                </tr>
              )}
              {list.map((r) =>
                r.locked || !editable ? (
                  <tr key={r.key}>
                    <td>
                      <span className="inline-flex items-center gap-1 text-fg-2">
                        {r.locked && <Lock size={11} className="text-fg-3" />}
                        {CATEGORIES.find((c) => c.value === r.category)?.short}
                      </span>
                    </td>
                    <td className="text-fg">{r.description}</td>
                    <td className="num">{r.quantity}</td>
                    <td className="num">{fmtMoney(num(r.unitPrice))}</td>
                    <td className="num font-medium text-fg">{fmtMoney(lineAmount(num(r.quantity), num(r.unitPrice)))}</td>
                    {billed && <td className="text-fg-3">{r.mark || "—"}</td>}
                    <td />
                  </tr>
                ) : (
                  <tr key={r.key}>
                    <td className="!px-2">
                      <select className="input" value={r.category} onChange={(e) => set(r.key, { category: e.target.value as ChargeCategory })}>
                        {cats.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="!px-2">
                      <input className="input uppercase" list="charge-suggestions" value={r.description} onChange={(e) => set(r.key, { description: e.target.value })} />
                    </td>
                    <td className="!px-2">
                      <input className="input text-right" type="number" min={0} step="any" value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} />
                    </td>
                    <td className="!px-2">
                      <input className="input text-right" type="number" min={0} step="any" value={r.unitPrice} onChange={(e) => set(r.key, { unitPrice: e.target.value })} />
                    </td>
                    <td className="num font-medium text-fg">{fmtMoney(lineAmount(num(r.quantity), num(r.unitPrice)))}</td>
                    {billed && (
                      <td className="!px-2">
                        <input className="input" value={r.mark} placeholder={r.category === "Service" ? `VAT ${vatPercent}%` : ""} onChange={(e) => set(r.key, { mark: e.target.value })} />
                      </td>
                    )}
                    <td className="!px-1">
                      <button className="btn-ghost rounded-lg p-1.5 text-fg-3" aria-label="Remove line" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
        {editable && (
          <div className="flex flex-wrap gap-1.5 px-5 pb-1 pt-2">
            {cats.map((c) => (
              <button key={c.value} className="btn btn-sm btn-ghost" title={c.hint} onClick={() => add(c.value)}>
                <Plus size={12} /> {c.short}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="card overflow-hidden">
      <datalist id="charge-suggestions">
        {SUGGESTIONS.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold text-fg">Declaration {d.declarationNo}</h3>
            {d.toIssue.length === 0 && issued.length > 0 ? (
              <span className="status-tag paid">Invoiced</span>
            ) : d.toIssue.length > 0 ? (
              <span className="status-tag pending">{d.toIssue.length} to issue</span>
            ) : (
              <span className="status-tag neutral">No charges yet</span>
            )}
            {d.totals.clearFee > 0 && (
              <span className={`status-tag ${d.brokerPaidOn ? "paid" : "neutral"}`}>{d.brokerPaidOn ? "Broker paid" : "Broker unpaid"}</span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-fg-3">
            Lodged {fmtDate(d.declarationDate)}
            {d.portCode ? ` · ${d.portCode} ${d.portName}` : ""} · invoice date {fmtDate(d.billingDate)} · 1 USD = {d.exchangeRate.toLocaleString()} KHR · CM {fmtMoney(d.commission)}
          </p>
        </div>
        <div className="relative flex items-center gap-2">
          {data.canManageAccounting && d.toIssue.length > 0 && !dirty && (
            <button className="btn btn-primary" disabled={busy} onClick={issue}>
              <FileCheck2 size={14} /> Issue {d.toIssue.map((t) => DOC_LABEL[t].toLowerCase()).join(", ")}
            </button>
          )}
          {((editable && onEdit) || (d.canDelete && onDelete)) && (
            <button className="btn-icon" aria-label="More" onClick={() => setMenu(!menu)}>
              <MoreHorizontal size={16} />
            </button>
          )}
          {menu && (
            <div className="absolute right-0 top-10 z-20 w-44 rounded-xl border border-line bg-surface p-1 shadow-lg" onMouseLeave={() => setMenu(false)}>
              {editable && onEdit && (
                <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-subtle" onClick={() => { setMenu(false); onEdit?.(); }}>
                  <Pencil size={13} /> Edit declaration
                </button>
              )}
              {d.canDelete && onDelete && (
                <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-rose-600 hover:bg-subtle" onClick={() => { setMenu(false); onDelete?.(); }}>
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="px-5 pt-4">
          <Alert>{error}</Alert>
        </div>
      )}

      {group(true)}
      <div className="mt-2 border-t border-line" />
      {group(false)}

      {/* Figures */}
      <div className="mt-3 grid grid-cols-2 border-t border-line sm:grid-cols-5">
        {[
          ["Tax invoice", fmtMoney(service + vat), `${fmtMoney(service)} + VAT ${fmtMoney(vat)}`],
          ["Disbursement", fmtMoney(sum("Reimbursement")), "No VAT"],
          ["Debit note", fmtMoney(sum("DebitNote")), "No VAT"],
          ["Costs", fmtMoney(costs), `Clear fee ${fmtMoney(sum("BrokerFee"))} · THC ${fmtMoney(sum("Thc"))}`],
          ["Net profit", fmtMoney(profit), "VAT is not profit"],
        ].map(([label, value, hint], i) => (
          <div key={label} className={`border-line px-5 py-3 ${i < 4 ? "sm:border-r" : ""}`}>
            <div className="text-[11px] text-fg-3">{label}</div>
            <div className={`text-[15px] font-semibold tabular-nums ${label === "Net profit" ? (profit < 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400") : "text-fg"}`}>
              {value}
            </div>
            <div className="truncate text-[11px] text-fg-3">{hint}</div>
          </div>
        ))}
      </div>

      {/* Documents + save */}
      {(d.documents.length > 0 || dirty) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-inset px-5 py-3">
          {d.documents.map((doc) =>
            canSeeDocuments ? (
              <Link
                key={doc.id}
                to={paths.printDocument(doc.id)}
                className={`status-tag ${doc.status === "Issued" ? "completed" : "neutral line-through"} hover:underline`}
                title={`${DOC_LABEL[doc.type]} · ${fmtMoney(doc.total)}`}
              >
                <Printer size={11} /> {doc.docNo}
              </Link>
            ) : (
              <span key={doc.id} className={`status-tag ${doc.status === "Issued" ? "completed" : "neutral line-through"}`}>
                {doc.docNo}
              </span>
            ),
          )}
          {dirty && (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs text-fg-3">Unsaved changes</span>
              <button className="btn btn-sm btn-secondary" disabled={busy} onClick={() => setRows(toRows(d))}>
                Discard
              </button>
              <button className="btn btn-sm btn-primary" disabled={busy} onClick={save}>
                <Save size={13} /> Save charges
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
