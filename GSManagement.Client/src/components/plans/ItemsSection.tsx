import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, ChevronsUpDown, ClipboardPaste, DollarSign, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import ImportLineModal from "./ImportLineModal";
import { Section } from "./FormKit";
import { boxClass, usePlanForm } from "../../lib/planFormContext";
import { blankInvoice, blankLine, IMPORT_LINE_REQUIRED, importLineMissing, toNum, type InvoiceForm, type LineForm } from "../../lib/planForm";
import { fmtMoney, fmtQty, parsePastedLines } from "../../lib/customs";
import { fetchCdcOptions, fetchCustomsLookups } from "../../services/customsService";
import type { CdcOption } from "../../types/customs";

const cell = `${boxClass} h-8 px-2 text-xs`;
const num = (v: string) => toNum(v);

/**
 * The cargo invoices and their lines. Imports list the client's CDC master-list items (their
 * quantity draws the balance down); exports list PO, style, PCS, CTNS and FOB.
 */
export default function ItemsSection({
  stored,
  canOverride,
}: {
  /** Quantity of each CDC item already saved on this shipment (it's added back to the balance). */
  stored: Map<string, number>;
  canOverride: boolean;
}) {
  const { form, set, readOnly } = usePlanForm();
  const imp = form.direction === "Import";
  const [options, setOptions] = useState<CdcOption[]>([]);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [paste, setPaste] = useState<{ invoiceKey: string; text: string } | null>(null);
  // A list switch waiting for the user's yes: it removes the items picked from the old list.
  const [switching, setSwitching] = useState<{ invoiceKey: string; toId: string } | null>(null);
  // Import line open in the popup (a line not on the invoice yet is a new one).
  const [editing, setEditing] = useState<{ invoiceKey: string; line: LineForm } | null>(null);
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    if (!imp || !form.clientId) return;
    fetchCdcOptions(Number(form.clientId)).then(setOptions, () => setOptions([]));
  }, [imp, form.clientId]);
  useEffect(() => {
    if (imp) fetchCustomsLookups().then((l) => setRate(l.currentRate), () => setRate(null));
  }, [imp]);

  const optionById = useMemo(() => new Map(options.map((o) => [String(o.id), o])), [options]);
  // The client's open master lists, newest first (the server's order).
  const lists = useMemo(() => {
    const seen = new Map<string, string>();
    for (const o of options) if (!seen.has(String(o.masterListId))) seen.set(String(o.masterListId), o.cdcNo);
    return [...seen.entries()].map(([id, cdcNo]) => ({ id, cdcNo }));
  }, [options]);
  // The invoice's list: the one picked, or the only open list when there is just one.
  const listOf = (inv: InvoiceForm) => inv.cdcMasterListId || (lists.length === 1 ? lists[0].id : "");
  // Balance of an item before this shipment: what the server reports plus what this shipment had saved.
  const before = (id: string) => (optionById.get(id)?.balance ?? 0) + (stored.get(id) ?? 0);
  // Lines of the invoice holding an item that isn't on list `id`.
  const offList = (inv: InvoiceForm, id: string) =>
    inv.lines.filter((l) => l.cdcItemId && String(optionById.get(l.cdcItemId)?.masterListId ?? "") !== id);
  // Another list: straight away when nothing is picked yet, else after the user confirms.
  const changeList = (inv: InvoiceForm, id: string) => {
    if (offList(inv, id).length > 0) setSwitching({ invoiceKey: inv.key, toId: id });
    else setInvoice(inv.key, { cdcMasterListId: id, cdcNo: lists.find((l) => l.id === id)?.cdcNo ?? "" });
  };
  // Confirmed: the old list's lines go; their quantity is back on that list once the shipment is saved.
  const applySwitch = () => {
    if (!switching) return;
    const inv = form.invoices.find((i) => i.key === switching.invoiceKey);
    if (inv) {
      const gone = new Set(offList(inv, switching.toId).map((l) => l.key));
      const lines = inv.lines.filter((l) => !gone.has(l.key));
      setInvoice(inv.key, {
        cdcMasterListId: switching.toId,
        cdcNo: lists.find((l) => l.id === switching.toId)?.cdcNo ?? "",
        lines: lines.length ? lines : [blankLine()],
      });
    }
    setSwitching(null);
  };

  // What each CDC item has left after this shipment.
  const over = useMemo(() => {
    const wanted = new Map<string, number>();
    for (const l of form.invoices.flatMap((i) => i.lines))
      if (l.cdcItemId) wanted.set(l.cdcItemId, (wanted.get(l.cdcItemId) ?? 0) + num(l.quantity));
    const left = new Map<string, { left: number; option: CdcOption }>();
    for (const [id, qty] of wanted) {
      const o = optionById.get(id);
      if (o) left.set(id, { left: o.balance + (stored.get(id) ?? 0) - qty, option: o });
    }
    return left;
  }, [form.invoices, optionById, stored]);

  // Import lines with something on them (the form starts an invoice with one empty line).
  const filledLines = (inv: InvoiceForm) =>
    inv.lines.filter((l) => [l.description, l.cdcItemId, l.quantity, l.unitPrice, l.hsCode, l.ctns].some((x) => x.trim() !== ""));
  const usedElsewhere = (itemId: string, lineKey: string) =>
    form.invoices.flatMap((i) => i.lines).reduce((a, l) => a + (l.cdcItemId === itemId && l.key !== lineKey ? num(l.quantity) : 0), 0);
  // The popup's line goes onto its invoice: in place when it's there, else at the end.
  const commitLine = (invoiceKey: string, line: LineForm) =>
    set({
      invoices: form.invoices.map((i) => {
        if (i.key !== invoiceKey) return i;
        const o = line.cdcItemId ? optionById.get(line.cdcItemId) : undefined;
        const lines = filledLines(i);
        return {
          ...i,
          cdcMasterListId: o ? String(o.masterListId) : i.cdcMasterListId,
          cdcNo: o ? o.cdcNo : i.cdcNo,
          lines: lines.some((l) => l.key === line.key) ? lines.map((l) => (l.key === line.key ? line : l)) : [...lines, line],
        };
      }),
    });

  const setInvoice = (k: string, patch: Partial<InvoiceForm>) =>
    set({ invoices: form.invoices.map((i) => (i.key === k ? { ...i, ...patch } : i)) });
  const setLine = (ik: string, lk: string, patch: Partial<LineForm>) =>
    set({ invoices: form.invoices.map((i) => (i.key === ik ? { ...i, lines: i.lines.map((l) => (l.key === lk ? { ...l, ...patch } : l)) } : i)) });
  const reasonFor = (id: string) => form.invoices.flatMap((i) => i.lines).find((l) => l.cdcItemId === id && l.overrideReason)?.overrideReason ?? "";
  const setReason = (id: string, reason: string) =>
    set({ invoices: form.invoices.map((i) => ({ ...i, lines: i.lines.map((l) => (l.cdcItemId === id ? { ...l, overrideReason: reason } : l)) })) });

  const allOpen = closed.size === 0;
  const totals = form.invoices.flatMap((i) => i.lines).reduce(
    (t, l) => ({ pcs: t.pcs + num(l.quantity), ctns: t.ctns + num(l.ctns), cbm: t.cbm + num(l.cbm), fob: t.fob + Math.round(num(l.quantity) * num(l.unitPrice) * 100) / 100 }),
    { pcs: 0, ctns: 0, cbm: 0, fob: 0 },
  );

  return (
    <Section
      title={imp ? "Cargo Invoice & CDC Items" : "Cargo, Pricing & FOB"}
      icon={DollarSign}
      cols={1}
      action={
        // An import shipment has one invoice (it draws on one CDC master list): no adding more.
        imp ? undefined : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setClosed(allOpen ? new Set(form.invoices.map((i) => i.key)) : new Set())}
          >
            <ChevronsUpDown size={13} /> {allOpen ? "Collapse all" : "Expand all"}
          </button>
          {!readOnly && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => set({ invoices: [...form.invoices, blankInvoice(form.invoices[0]?.invoiceDate ?? "")] })}
            >
              <Plus size={13} /> Add Invoice
            </button>
          )}
        </div>
        )
      }
    >
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-fg-3">
        <span>
          {form.invoices.length} invoice{form.invoices.length === 1 ? "" : "s"}
        </span>
        {!imp && <span>CTNS <strong className="text-fg">{fmtQty(totals.ctns)}</strong></span>}
        <span>{imp ? "Quantity" : "PCS"} <strong className="text-fg">{fmtQty(totals.pcs)}</strong></span>
        {!imp && <span>CBM <strong className="text-fg">{fmtQty(totals.cbm)}</strong></span>}
        <span>{imp ? "Amount" : "Total FOB"} <strong className="text-fg">{fmtMoney(totals.fob)} USD</strong></span>
      </div>

      {form.invoices.map((inv, gi) => {
        const isOpen = !closed.has(inv.key);
        const amount = inv.lines.reduce((a, l) => a + Math.round(num(l.quantity) * num(l.unitPrice) * 100) / 100, 0);
        return (
          <div key={inv.key} className="overflow-hidden rounded-xl border border-line">
            <div className="flex flex-wrap items-center gap-3 bg-inset px-3 py-2.5">
              <button
                type="button"
                className="btn-ghost rounded-lg p-1"
                aria-label={isOpen ? "Collapse" : "Expand"}
                onClick={() => setClosed((s) => { const n = new Set(s); if (n.has(inv.key)) n.delete(inv.key); else n.add(inv.key); return n; })}
              >
                {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
              <div className="w-48">
                <input
                  aria-label="Invoice no."
                  className={`${cell} font-semibold uppercase`}
                  placeholder={`Invoice ${gi + 1} no.`}
                  value={inv.invoiceNo}
                  onChange={(e) => setInvoice(inv.key, { invoiceNo: e.target.value })}
                  disabled={readOnly}
                />
              </div>
              <input
                aria-label="Invoice date"
                type="date"
                className={`${cell} w-36`}
                value={inv.invoiceDate}
                onChange={(e) => setInvoice(inv.key, { invoiceDate: e.target.value })}
                disabled={readOnly}
              />
              <input
                aria-label="Currency"
                className={`${cell} w-16 uppercase`}
                maxLength={3}
                value={inv.currency}
                onChange={(e) => setInvoice(inv.key, { currency: e.target.value })}
                disabled={readOnly}
              />
              <span className="ml-auto text-xs text-fg-3">
                {inv.lines.length} {imp ? "item" : "line"}
                {inv.lines.length === 1 ? "" : "s"} · <strong className="text-fg">{fmtMoney(amount)}</strong> {inv.currency}
              </span>
              {!readOnly && !imp && form.invoices.length > 0 && (
                <button
                  type="button"
                  className="btn-ghost rounded-lg p-1.5 text-fg-3 hover:text-rose-600"
                  aria-label="Remove invoice"
                  onClick={() => set({ invoices: form.invoices.filter((i) => i.key !== inv.key) })}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            {isOpen && (
              <div className="p-3">
                {imp && (lists.length > 0 || inv.cdcMasterListId) && (
                  <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-subtle px-3 py-2">
                    <label htmlFor={`cdc-list-${inv.key}`} className="text-xs font-semibold text-fg">
                      CDC master list
                    </label>
                    <select
                      id={`cdc-list-${inv.key}`}
                      className={`${cell} w-72 ${listOf(inv) ? "" : "border-amber-400"}`}
                      value={listOf(inv)}
                      onChange={(e) => changeList(inv, e.target.value)}
                      disabled={readOnly}
                    >
                      <option value="">Choose the CDC master list…</option>
                      {lists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.cdcNo}
                        </option>
                      ))}
                      {inv.cdcMasterListId && !lists.some((l) => l.id === inv.cdcMasterListId) && (
                        <option value={inv.cdcMasterListId}>{inv.cdcNo || inv.cdcMasterListId} (closed)</option>
                      )}
                    </select>
                    <span className="text-[11px] text-fg-3">
                      Every CDC item on this invoice comes from this list; items of another list can't be mixed in.
                    </span>
                  </div>
                )}
                {imp ? (
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <table className="w-full min-w-[1040px] table-fixed text-xs">
                      <colgroup>
                        <col className="w-10" />
                        <col className="w-20" />
                        <col />
                        <col className="w-24" />
                        <col className="w-16" />
                        <col className="w-24" />
                        <col className="w-24" />
                        <col className="w-28" />
                        <col className="w-28" />
                        <col className="w-24" />
                        <col className="w-20" />
                      </colgroup>
                      <thead className="bg-subtle">
                        <tr className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                          <th className="px-3 py-2.5 text-left">No.</th>
                          <th className="px-3 py-2.5 text-left">CDC No.</th>
                          <th className="px-3 py-2.5 text-left">Description</th>
                          <th className="px-3 py-2.5 text-right">Qty</th>
                          <th className="px-3 py-2.5 text-left">Unit</th>
                          <th className="px-3 py-2.5 text-right">N.W (KGS)</th>
                          <th className="px-3 py-2.5 text-right">G.W (KGS)</th>
                          <th className="px-3 py-2.5 text-right">Unit Price (USD)</th>
                          <th className="px-3 py-2.5 text-right">Amount (USD)</th>
                          <th className="px-3 py-2.5 text-right">Qty of Pkgs</th>
                          <th className="px-3 py-2.5" />
                        </tr>
                      </thead>
                      <tbody>
                        {filledLines(inv).length === 0 && (
                          <tr>
                            <td colSpan={11} className="border-t border-line px-3 py-6 text-center text-fg-3">
                              No items yet.{!readOnly && listOf(inv) ? " Add the first item from the CDC master list." : ""}
                            </td>
                          </tr>
                        )}
                        {filledLines(inv).map((l, li) => {
                          const check = l.cdcItemId ? over.get(l.cdcItemId) : undefined;
                          const o = l.cdcItemId ? optionById.get(l.cdcItemId) : undefined;
                          const priceOff = o && l.unitPrice.trim() !== "" && num(l.unitPrice) !== o.unitPrice;
                          const missing = importLineMissing(l);
                          const q = (v: string) => (num(v) ? fmtQty(num(v)) : <span className="text-fg-3">—</span>);
                          return (
                            <tr
                              key={l.key}
                              className="cursor-pointer border-t border-line align-top hover:bg-subtle"
                              onClick={() => setEditing({ invoiceKey: inv.key, line: l })}
                            >
                              <td className="px-3 py-2.5 text-fg-3">{li + 1}</td>
                              <td className="px-3 py-2.5">
                                {o || l.cdcItemId ? (
                                  <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-fg-2">{o?.declareRef ?? "CDC"}</span>
                                ) : (
                                  <span className="text-fg-3">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="truncate font-medium text-fg" title={l.description || o?.name}>
                                  {l.description || o?.name || "—"}
                                </div>
                                {(l.hsCode || l.customsProcedure) && (
                                  <div className="mt-0.5 text-[11px] text-fg-3">
                                    {[l.hsCode && `HS ${l.hsCode}`, l.customsProcedure && `CPC ${l.customsProcedure}`].filter(Boolean).join(" · ")}
                                  </div>
                                )}
                                {check && (
                                  <div className={`mt-0.5 text-[11px] ${check.left < 0 ? "font-semibold text-rose-600" : "text-fg-3"}`}>
                                    {check.left < 0
                                      ? `${fmtQty(-check.left)} ${check.option.unit} over the CDC list`
                                      : `${fmtQty(check.left)} ${check.option.unit} left after this shipment`}
                                  </div>
                                )}
                                {missing.length > 0 && (
                                  <div className="mt-0.5 text-[11px] font-medium text-amber-600">
                                    Missing: {IMPORT_LINE_REQUIRED.filter(([k]) => missing.includes(k)).map(([, name]) => name).join(", ")}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">{q(l.quantity)}</td>
                              <td className="px-3 py-2.5">{l.unit || <span className="text-fg-3">—</span>}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums">{q(l.netWeightKg)}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums">{q(l.grossWeightKg)}</td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {num(l.unitPrice) ? fmtMoney(num(l.unitPrice)) : <span className="text-fg-3">—</span>}
                                {o && (l.unitPrice.trim() === "" || priceOff) && (
                                  <div className={`text-[11px] ${priceOff ? "text-amber-600" : "text-fg-3"}`}>List {fmtMoney(o.unitPrice)}</div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right font-medium tabular-nums text-fg">
                                {fmtMoney(Math.round(num(l.quantity) * num(l.unitPrice) * 100) / 100)}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums">
                                {q(l.ctns)}
                                {l.packageType && <span className="ml-1 text-fg-3">{l.packageType}</span>}
                              </td>
                              <td className="whitespace-nowrap px-2 py-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  className="btn-ghost rounded-lg p-1.5 text-fg-3 hover:text-fg"
                                  aria-label={readOnly ? "View item" : "Edit item"}
                                  onClick={() => setEditing({ invoiceKey: inv.key, line: l })}
                                >
                                  {readOnly ? <Eye size={13} /> : <Pencil size={13} />}
                                </button>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    className="btn-ghost rounded-lg p-1.5 text-fg-3 hover:text-rose-600"
                                    aria-label="Remove item"
                                    onClick={() => setInvoice(inv.key, { lines: inv.lines.filter((x) => x.key !== l.key) })}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                          <th className="w-7 pb-2">No.</th>
                          <th className="min-w-52 pb-2">Description</th>
                          <th className="w-24 pb-2">PO No.</th>
                          <th className="w-24 pb-2">Style</th>
                          <th className="w-24 pb-2 text-right">PCS</th>
                          <th className="w-20 pb-2 text-right">CTNS</th>
                          <th className="w-24 pb-2 text-right">Net Wt (KGS)</th>
                          <th className="w-24 pb-2 text-right">Gross Wt (KGS)</th>
                          <th className="w-20 pb-2 text-right">CBM</th>
                          <th className="w-24 pb-2 text-right">Unit Price (USD)</th>
                          <th className="w-28 pb-2 text-right">Line Total (USD)</th>
                          {!readOnly && <th className="w-8 pb-2" />}
                        </tr>
                      </thead>
                      <tbody>
                        {inv.lines.map((l, li) => {
                          const n = (k: keyof LineForm) => (
                            <td className="px-1 py-1">
                              <input
                                className={`${cell} text-right`}
                                inputMode="decimal"
                                value={l[k] as string}
                                onChange={(e) => setLine(inv.key, l.key, { [k]: e.target.value })}
                                disabled={readOnly}
                              />
                            </td>
                          );
                          const t = (k: keyof LineForm, extra = "") => (
                            <td className="px-1 py-1">
                              <input
                                className={`${cell} ${extra}`}
                                value={l[k] as string}
                                onChange={(e) => setLine(inv.key, l.key, { [k]: e.target.value })}
                                disabled={readOnly}
                              />
                            </td>
                          );
                          return (
                            <tr key={l.key} className="align-top">
                              <td className="pt-2.5 text-fg-3">{li + 1}</td>
                              {t("description")}
                              {t("poNo", "uppercase")}
                              {t("styleNo", "uppercase")}
                              {n("quantity")}
                              {n("ctns")}
                              {n("netWeightKg")}
                              {n("grossWeightKg")}
                              {n("cbm")}
                              {n("unitPrice")}
                              <td className="px-2 pt-2.5 text-right font-medium tabular-nums text-fg">
                                {fmtMoney(Math.round(num(l.quantity) * num(l.unitPrice) * 100) / 100)}
                              </td>
                              {!readOnly && (
                                <td className="pt-1.5">
                                  <button
                                    type="button"
                                    className="btn-ghost rounded-lg p-1.5 text-fg-3"
                                    aria-label="Remove line"
                                    onClick={() => setInvoice(inv.key, { lines: inv.lines.filter((x) => x.key !== l.key) })}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {!readOnly && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() =>
                        imp ? setEditing({ invoiceKey: inv.key, line: blankLine() }) : setInvoice(inv.key, { lines: [...inv.lines, blankLine()] })
                      }
                      disabled={imp && !listOf(inv)}
                      title={imp && !listOf(inv) ? "Choose the invoice's CDC master list first" : undefined}
                    >
                      <Plus size={13} /> Add {imp ? "item" : "line"}
                    </button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => setPaste({ invoiceKey: inv.key, text: "" })}>
                      <ClipboardPaste size={13} /> Paste from Excel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {[...over.entries()].filter(([, v]) => v.left < 0).length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-500/30 dark:bg-rose-500/5">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400">
            <AlertTriangle size={16} /> These items exceed the remaining CDC balance
          </div>
          <div className="space-y-2">
            {[...over.entries()]
              .filter(([, v]) => v.left < 0)
              .map(([id, v]) => (
                <div key={id} className="grid gap-2 sm:grid-cols-[1fr_1.3fr] sm:items-center">
                  <div className="text-xs text-fg-2">
                    <strong className="text-fg">{v.option.declareRef}</strong> {v.option.name}: {fmtQty(-v.left)} {v.option.unit} over
                  </div>
                  {canOverride && !readOnly ? (
                    <input
                      className={boxClass}
                      placeholder="Reason to import it anyway (e.g. amendment applied)"
                      value={reasonFor(id)}
                      onChange={(e) => setReason(id, e.target.value)}
                    />
                  ) : (
                    <span className="text-xs text-fg-3">
                      {reasonFor(id) ? `Approved: “${reasonFor(id)}”` : "Lower the quantity, or ask the Operations Manager to approve it."}
                    </span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {switching &&
        (() => {
          const inv = form.invoices.find((i) => i.key === switching.invoiceKey);
          if (!inv) return null;
          const gone = offList(inv, switching.toId);
          const from = inv.cdcNo || lists.find((l) => l.id === inv.cdcMasterListId)?.cdcNo || "the current list";
          const to = lists.find((l) => l.id === switching.toId)?.cdcNo || "no list";
          return (
            <Modal
              title="Change the CDC master list?"
              description={`An invoice takes its items from one CDC master list only. Switching from ${from} to ${to} removes the ${gone.length} item line${gone.length === 1 ? "" : "s"} below from this invoice.`}
              onClose={() => setSwitching(null)}
              width="lg"
              footer={
                <>
                  <button type="button" className="btn btn-secondary" onClick={() => setSwitching(null)}>
                    No, keep {from}
                  </button>
                  <button type="button" className="btn btn-primary" onClick={applySwitch}>
                    Yes, switch to {to}
                  </button>
                </>
              }
            >
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-fg-3">
                    <th className="pb-2">Item</th>
                    <th className="pb-2 text-right">Qty returned</th>
                    <th className="pb-2 text-right">Balance back to</th>
                  </tr>
                </thead>
                <tbody>
                  {gone.map((l) => {
                    const o = optionById.get(l.cdcItemId);
                    return (
                      <tr key={l.key} className="border-t border-line">
                        <td className="py-1.5">
                          {o ? <strong className="text-fg">{o.declareRef} </strong> : null}
                          {o?.name ?? l.description}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {fmtQty(num(l.quantity))} {o?.unit ?? l.unit}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{o ? `${fmtQty(before(l.cdcItemId))} ${o.unit}` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-fg-3">
                The quantities go back to {from} when you save the shipment. Close without saving and nothing changes.
              </p>
            </Modal>
          );
        })()}

      {editing &&
        (() => {
          const inv = form.invoices.find((i) => i.key === editing.invoiceKey);
          if (!inv) return null;
          return (
            <ImportLineModal
              lines={filledLines(inv)}
              start={editing.line}
              options={options.filter((o) => String(o.masterListId) === listOf(inv))}
              optionById={optionById}
              balanceBefore={before}
              usedElsewhere={usedElsewhere}
              rate={rate}
              listChosen={!!listOf(inv)}
              readOnly={readOnly}
              onCommit={(line) => commitLine(inv.key, line)}
              onClose={() => setEditing(null)}
            />
          );
        })()}

      {paste && (
        <Modal
          title="Paste lines from Excel"
          description={imp ? "Columns: Description, HS code, Quantity, Unit, Unit price." : "Columns: Description, HS code, PCS, Unit, Unit price."}
          onClose={() => setPaste(null)}
          width="lg"
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setPaste(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!parsePastedLines(paste.text).length}
                onClick={() => {
                  const rows = parsePastedLines(paste.text);
                  set({
                    invoices: form.invoices.map((i) =>
                      i.key !== paste.invoiceKey
                        ? i
                        : { ...i, lines: [...i.lines.filter((x) => x.description.trim() || x.cdcItemId), ...rows.map((r) => ({ ...blankLine(), ...r }))] },
                    ),
                  });
                  setPaste(null);
                }}
              >
                Add {parsePastedLines(paste.text).length || ""} lines
              </button>
            </>
          }
        >
          <textarea
            autoFocus
            className="input min-h-48 font-mono text-xs"
            value={paste.text}
            onChange={(e) => setPaste({ ...paste, text: e.target.value })}
            placeholder={"Knitted fabric 100% polyester\t6006.32\t12,500\tYDS\t1.85"}
          />
        </Modal>
      )}
    </Section>
  );
}
