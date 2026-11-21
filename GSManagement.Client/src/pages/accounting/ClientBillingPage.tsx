import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Ban, FileCheck2, FilePlus2, Loader2, Plus, Printer, Trash2, Wallet } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import Modal from "../../components/ui/Modal";
import MonthPicker from "../../components/ui/MonthPicker";
import VoidModal from "../../components/customs/VoidModal";
import { useAsync } from "../../hooks/useAsync";
import { useMonthParam } from "../../hooks/useMonthParam";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { DOC_LABEL, DOC_SHORT, PAYMENT_LABEL, fmtDate, fmtMoney, fmtMonth, lineAmount, monthParts, toMonth, todayIso } from "../../lib/customs";
import { fetchClientBilling, issueMonth, issueOtherDebitNote, recordReceipt, voidDocument, voidReceipt } from "../../services/customsService";
import type { ClientBilling, DocumentListItem, PaymentMethod, Receipt, Statement } from "../../types/customs";

type Dialog =
  | { kind: "pay"; statement: Statement }
  | { kind: "debitNote" }
  | { kind: "voidDoc"; doc: DocumentListItem }
  | { kind: "voidReceipt"; receipt: Receipt };

/**
 * One client's month, in three steps: issue each declaration's documents, the two account
 * statements they make, and the payments received against them.
 */
export default function ClientBillingPage() {
  const { clientId: idParam } = useParams();
  const clientId = Number(idParam);
  const [month, setMonth] = useMonthParam();
  const billing = useAsync(useCallback(() => fetchClientBilling(clientId, month), [clientId, month]), "Could not load the client's billing.");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { year, month: m } = monthParts(month);
  const b = billing.data;

  const done = (message: string) => {
    setDialog(null);
    setNotice(message);
    setError(null);
    void billing.reload();
  };

  async function issueAll() {
    setBusy(true);
    setError(null);
    try {
      const r = await issueMonth(clientId, month);
      done(r.issued ? `Issued ${r.docNos.join(", ")}.` : r.skipped[0] ?? "Nothing to issue.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not issue the documents."));
    } finally {
      setBusy(false);
    }
  }

  if (billing.error && !b) return <Alert>{billing.error}</Alert>;
  if (!b)
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-xs text-fg-3">
        <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading…
      </div>
    );

  const toIssue = b.declarations.reduce((a, d) => a + d.toIssue.length, 0);
  const live = b.documents.filter((d) => d.status === "Issued");

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link to={paths.billing(month)} className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            ← Client Billing
          </Link>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-fg">{b.clientName}</h2>
          <p className="text-[13px] text-fg-3">{fmtMonth(month)} month-end pack</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <MonthPicker year={year} month={m} onChange={(y, mm) => setMonth(toMonth(y, mm))} />
          {live.length > 0 && (
            <Link to={paths.printPack(clientId, month)} className="btn btn-secondary">
              <Printer size={14} /> Print month pack
            </Link>
          )}
        </div>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

      {/* 1. Shipment documents */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h3 className="text-[15px] font-semibold text-fg">1 · Shipment documents</h3>
            <p className="text-xs text-fg-3">Each declaration's tax invoice, disbursement and debit note, issued from its charge sheet.</p>
          </div>
          <div className="flex gap-2">
            {b.canManage && (
              <button className="btn btn-secondary" onClick={() => setDialog({ kind: "debitNote" })}>
                <FilePlus2 size={14} /> Other debit note
              </button>
            )}
            {b.canManage && toIssue > 0 && (
              <button className="btn btn-primary" disabled={busy} onClick={issueAll}>
                <FileCheck2 size={14} /> {busy ? "Issuing…" : `Issue ${toIssue} document${toIssue === 1 ? "" : "s"}`}
              </button>
            )}
          </div>
        </div>
        {b.declarations.length === 0 ? (
          <EmptyState title="No declarations this month" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Declaration</th>
                <th>Inv. date</th>
                <th className="num">Service</th>
                <th className="num">Reimb.</th>
                <th className="num">Debit note</th>
                <th>Documents</th>
              </tr>
            </thead>
            <tbody>
              {b.declarations.map((d) => (
                <tr key={d.declarationId}>
                  <td>
                    <Link to={paths.shipmentDetail(d.shipmentId)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                      {d.jobNo}
                    </Link>
                  </td>
                  <td>{d.declarationNo}</td>
                  <td>{fmtDate(d.billingDate)}</td>
                  <td className="num">{fmtMoney(d.service)}</td>
                  <td className="num">{fmtMoney(d.reimbursement)}</td>
                  <td className="num">{fmtMoney(d.debitNote)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {d.documents
                        .filter((x) => x.status === "Issued")
                        .map((x) => (
                          <Link key={x.id} to={paths.printDocument(x.id)} className="status-tag completed hover:underline">
                            {x.docNo}
                          </Link>
                        ))}
                      {d.toIssue.map((t) => (
                        <span key={t} className="status-tag pending">
                          {DOC_SHORT[t]} to issue
                        </span>
                      ))}
                      {d.documents.length === 0 && d.toIssue.length === 0 && <span className="text-fg-3">No charges</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 2. Statements */}
      <section className="grid gap-4 md:grid-cols-2">
        {b.statements.map((s) => (
          <div key={s.kind} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-fg">2 · {s.label}</h3>
                <p className="text-xs text-fg-3">{s.kind === "Invoice" ? "Tax invoices (with VAT) and disbursements" : "Debit notes"}</p>
              </div>
              <span className={`status-tag ${s.total === 0 ? "neutral" : s.balance === 0 ? "paid" : s.paid > 0 ? "leave" : "progress"}`}>
                {s.total === 0 ? "Nothing billed" : s.balance === 0 ? "Paid" : s.paid > 0 ? "Partly paid" : "Awaiting payment"}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3">
              {[
                ["Billed", s.total],
                ["Received", s.paid],
                ["Balance", s.balance],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <dt className="text-[11px] text-fg-3">{k}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-fg">{fmtMoney(v as number)}</dd>
                </div>
              ))}
            </dl>
            {b.canManage && s.balance > 0 && (
              <button className="btn btn-primary mt-4" onClick={() => setDialog({ kind: "pay", statement: s })}>
                <Wallet size={14} /> Record payment
              </button>
            )}
          </div>
        ))}
      </section>

      {/* Documents of the month */}
      <section className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h3 className="text-[15px] font-semibold text-fg">Documents issued in {fmtMonth(month)}</h3>
        </div>
        {b.documents.length === 0 ? (
          <EmptyState title="No documents yet" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Type</th>
                <th>Date</th>
                <th>For</th>
                <th className="num">Total</th>
                <th>Status</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {b.documents.map((d) => (
                <tr key={d.id} className={d.status === "Void" ? "opacity-60" : undefined}>
                  <td className="font-semibold text-fg">{d.docNo}</td>
                  <td>{DOC_LABEL[d.type]}</td>
                  <td>{fmtDate(d.docDate)}</td>
                  <td className="max-w-72 truncate text-fg-2">{d.reference ?? "—"}</td>
                  <td className="num font-medium">{fmtMoney(d.total)}</td>
                  <td>
                    <span className={`status-tag ${d.status === "Issued" ? "completed" : "neutral"}`}>{d.status}</span>
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <Link to={paths.printDocument(d.id)} className="btn-ghost rounded-lg p-1.5" aria-label="Print">
                        <Printer size={14} />
                      </Link>
                      {b.canManage && d.status === "Issued" && (
                        <button className="btn-ghost rounded-lg p-1.5 text-rose-600" aria-label="Void" onClick={() => setDialog({ kind: "voidDoc", doc: d })}>
                          <Ban size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 3. Payments */}
      <section className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h3 className="text-[15px] font-semibold text-fg">3 · Payments received</h3>
          <p className="text-xs text-fg-3">Each payment issues an official receipt against one statement.</p>
        </div>
        {b.receipts.length === 0 ? (
          <EmptyState title="No payments recorded" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Date</th>
                <th>Statement</th>
                <th>Method</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {b.receipts.map((r) => (
                <tr key={r.id} className={r.status === "Void" ? "opacity-60" : undefined}>
                  <td className="font-semibold text-fg">{r.receiptNo}</td>
                  <td>{fmtDate(r.receiptDate)}</td>
                  <td>{r.kind === "Invoice" ? "ST-INV" : "STA-DN"}</td>
                  <td>
                    {PAYMENT_LABEL[r.method]}
                    {r.paymentRef ? <span className="text-fg-3"> · {r.paymentRef}</span> : null}
                  </td>
                  <td className="num font-medium">{fmtMoney(r.amount)}</td>
                  <td>
                    <span className={`status-tag ${r.status === "Issued" ? "paid" : "neutral"}`} title={r.voidReason ?? undefined}>
                      {r.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <Link to={paths.printReceipt(r.id)} className="btn-ghost rounded-lg p-1.5" aria-label="Print">
                        <Printer size={14} />
                      </Link>
                      {b.canManage && r.status === "Issued" && (
                        <button className="btn-ghost rounded-lg p-1.5 text-rose-600" aria-label="Void" onClick={() => setDialog({ kind: "voidReceipt", receipt: r })}>
                          <Ban size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {dialog?.kind === "pay" && <PaymentModal billing={b} statement={dialog.statement} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "debitNote" && <DebitNoteModal clientId={clientId} month={month} onClose={() => setDialog(null)} onDone={done} />}
      {(dialog?.kind === "voidDoc" || dialog?.kind === "voidReceipt") && (
        <VoidModal
          title={dialog.kind === "voidDoc" ? `Void ${dialog.doc.docNo}?` : `Void ${dialog.receipt.receiptNo}?`}
          hint={
            dialog.kind === "voidDoc"
              ? "It stays on record with its number, and its lines can be changed and issued again."
              : "The amount becomes due again on the statement."
          }
          onClose={() => setDialog(null)}
          onVoid={async (reason) => {
            if (dialog.kind === "voidDoc") await voidDocument(dialog.doc.id, reason);
            else await voidReceipt(dialog.receipt.id, reason);
            done(dialog.kind === "voidDoc" ? `${dialog.doc.docNo} voided.` : `${dialog.receipt.receiptNo} voided.`);
          }}
        />
      )}
    </div>
  );
}

function PaymentModal({ billing, statement, onClose, onDone }: { billing: ClientBilling; statement: Statement; onClose: () => void; onDone: (m: string) => void }) {
  const [amount, setAmount] = useState(String(statement.balance));
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>("BankTransfer");
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const r = await recordReceipt({
        clientId: billing.clientId, month: billing.month, kind: statement.kind, receiptDate: date, amount: Number(amount),
        method, paymentRef: ref || null, note: note || null,
      });
      onDone(`Receipt ${r.receiptNo} issued for ${fmtMoney(r.amount)}.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not record the payment."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Record payment"
      description={`${billing.clientName} · ${statement.label} · ${fmtMoney(statement.balance)} due`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy || !(Number(amount) > 0)} onClick={save}>
            {busy ? "Saving…" : "Issue receipt"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        {error && (
          <div className="col-span-2">
            <Alert>{error}</Alert>
          </div>
        )}
        <div>
          <label className="label">Amount (USD)</label>
          <input className="input" type="number" min={0} step="0.01" max={statement.balance} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="label">Received on</label>
          <input className="input" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label">Method</label>
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {Object.entries(PAYMENT_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Reference</label>
          <input className="input" placeholder="Bank ref / cheque no." value={ref} onChange={(e) => setRef(e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="label">Note</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function DebitNoteModal({ clientId, month, onClose, onDone }: { clientId: number; month: string; onClose: () => void; onDone: (m: string) => void }) {
  const lastDay = (() => {
    const { year, month: m } = monthParts(month);
    const d = new Date(year, m, 0);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return iso > todayIso() ? todayIso() : iso;
  })();
  const [date, setDate] = useState(lastDay);
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState([{ description: "", quantity: "1", unitPrice: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = lines.reduce((a, l) => a + lineAmount(Number(l.quantity) || 0, Number(l.unitPrice) || 0), 0);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const d = await issueOtherDebitNote({
        clientId, docDate: date, reference: reference || null,
        lines: lines.filter((l) => l.description.trim()).map((l) => ({ category: "DebitNote", description: l.description, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0 })),
      });
      onDone(`Debit note ${d.docNo} issued.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not issue the debit note."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Other debit note"
      description="For a charge of no shipment, e.g. a monthly service fee. Issued straight away."
      onClose={onClose}
      width="lg"
      footer={
        <>
          <span className="mr-auto text-xs text-fg-3">Total {fmtMoney(total)}</span>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy || total <= 0} onClick={save}>
            {busy ? "Issuing…" : "Issue debit note"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        <div className="grid grid-cols-[10rem_1fr] gap-3">
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label">For</label>
            <input className="input" placeholder="e.g. MIH service, October 2026" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
        </div>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_5rem_7rem_auto] gap-2">
            <input className="input uppercase" placeholder="Description" value={l.description} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, description: e.target.value } : x)))} />
            <input className="input text-right" type="number" min={0} value={l.quantity} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, quantity: e.target.value } : x)))} />
            <input className="input text-right" type="number" min={0} step="0.01" placeholder="Price" value={l.unitPrice} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, unitPrice: e.target.value } : x)))} />
            <button className="btn-ghost rounded-lg p-2 text-fg-3" aria-label="Remove" onClick={() => setLines(lines.filter((_, k) => k !== i))}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <button className="btn btn-sm btn-secondary" onClick={() => setLines([...lines, { description: "", quantity: "1", unitPrice: "" }])}>
          <Plus size={13} /> Add line
        </button>
      </div>
    </Modal>
  );
}
