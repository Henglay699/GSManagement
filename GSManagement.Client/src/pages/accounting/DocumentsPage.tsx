import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileText, Printer, Search } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import MonthPicker from "../../components/ui/MonthPicker";
import PageHeader from "../../components/ui/PageHeader";
import { useAsync } from "../../hooks/useAsync";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useMonthParam } from "../../hooks/useMonthParam";
import { paths } from "../../lib/paths";
import { DOC_LABEL, PAYMENT_LABEL, fmtDate, fmtMoney, monthParts, toMonth } from "../../lib/customs";
import { fetchDocuments, fetchReceipts } from "../../services/customsService";
import type { BillingDocStatus, BillingDocType } from "../../types/customs";

type View = "all" | BillingDocType | "receipts";
const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All documents" },
  { key: "TaxInvoice", label: "Tax invoices" },
  { key: "Disbursement", label: "Disbursements" },
  { key: "DebitNote", label: "Debit notes" },
  { key: "receipts", label: "Receipts" },
];

/** Register of every issued (and voided) document and official receipt. */
export default function DocumentsPage() {
  const [month, setMonth] = useMonthParam();
  const [view, setView] = useState<View>("all");
  const [status, setStatus] = useState<BillingDocStatus | "">("");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [page, setPage] = useState(1);
  const { year, month: m } = monthParts(month);

  const docs = useAsync(
    useCallback(
      () =>
        view === "receipts"
          ? Promise.resolve(null)
          : fetchDocuments({ month, type: view === "all" ? undefined : view, status: status || undefined, search: debounced || undefined, pageNumber: page, pageSize: 50 }),
      [month, view, status, debounced, page],
    ),
    "Could not load documents.",
  );
  const receipts = useAsync(
    useCallback(() => (view === "receipts" ? fetchReceipts(month) : Promise.resolve(null)), [month, view]),
    "Could not load receipts.",
  );
  const q = debounced.trim().toLowerCase();
  const receiptRows = (receipts.data ?? []).filter(
    (r) => (!status || r.status === status) && (!q || r.receiptNo.toLowerCase().includes(q) || r.clientName.toLowerCase().includes(q)),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title="Documents & Receipts"
        description="Every tax invoice, disbursement, debit note and official receipt. Void ones keep their number."
        actions={<MonthPicker year={year} month={m} onChange={(y, mm) => { setMonth(toMonth(y, mm)); setPage(1); }} />}
      />
      {(docs.error || receipts.error) && <Alert>{docs.error ?? receipts.error}</Alert>}

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="segmented overflow-x-auto" role="group">
            {VIEWS.map((v) => (
              <button key={v.key} aria-pressed={view === v.key} onClick={() => { setView(v.key); setPage(1); }}>
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value as BillingDocStatus | ""); setPage(1); }}>
              <option value="">Issued and void</option>
              <option value="Issued">Issued</option>
              <option value="Void">Void</option>
            </select>
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
              <input className="input w-64 pl-8" placeholder="Number, client or job" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
          </div>
        </div>

        {view === "receipts" ? (
          receiptRows.length === 0 ? (
            <EmptyState icon={<FileText size={32} />} title="No receipts this month" />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Statement</th>
                  <th>Method</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {receiptRows.map((r) => (
                  <tr key={r.id} className={r.status === "Void" ? "opacity-60" : undefined}>
                    <td className="font-semibold text-fg">{r.receiptNo}</td>
                    <td>{fmtDate(r.receiptDate)}</td>
                    <td>
                      <Link to={paths.clientBilling(r.clientId, r.periodMonth)} className="hover:underline">
                        {r.clientName}
                      </Link>
                    </td>
                    <td>
                      {r.kind === "Invoice" ? "ST-INV" : "STA-DN"} · {r.periodMonth}
                    </td>
                    <td>{PAYMENT_LABEL[r.method]}</td>
                    <td className="num font-medium">{fmtMoney(r.amount)}</td>
                    <td>
                      <span className={`status-tag ${r.status === "Issued" ? "paid" : "neutral"}`}>{r.status}</span>
                    </td>
                    <td>
                      <Link to={paths.printReceipt(r.id)} className="btn-ghost rounded-lg p-1.5" aria-label="Print">
                        <Printer size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (docs.data?.items.length ?? 0) === 0 ? (
          <EmptyState icon={<FileText size={32} />} title={docs.loading ? "Loading…" : "No documents this month"} />
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Type</th>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Job · declaration</th>
                  <th className="num">Subtotal</th>
                  <th className="num">VAT</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {docs.data!.items.map((d) => (
                  <tr key={d.id} className={d.status === "Void" ? "opacity-60" : undefined}>
                    <td className="font-semibold text-fg">{d.docNo}</td>
                    <td>{DOC_LABEL[d.type]}</td>
                    <td>{fmtDate(d.docDate)}</td>
                    <td>
                      <Link to={paths.clientBilling(d.clientId, d.docDate.slice(0, 7))} className="hover:underline">
                        {d.clientName}
                      </Link>
                    </td>
                    <td>
                      {d.shipmentId ? (
                        <Link to={paths.shipmentDetail(d.shipmentId)} className="text-indigo-600 hover:underline dark:text-indigo-400">
                          {d.jobNo} · {d.declarationNo}
                        </Link>
                      ) : (
                        <span className="text-fg-3">{d.reference ?? "No shipment"}</span>
                      )}
                    </td>
                    <td className="num">{fmtMoney(d.subtotal)}</td>
                    <td className="num">{d.vat ? fmtMoney(d.vat) : "—"}</td>
                    <td className="num font-medium text-fg">{fmtMoney(d.total)}</td>
                    <td>
                      <span className={`status-tag ${d.status === "Issued" ? "completed" : "neutral"}`}>{d.status}</span>
                    </td>
                    <td>
                      <Link to={paths.printDocument(d.id)} className="btn-ghost rounded-lg p-1.5" aria-label="Print">
                        <Printer size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(docs.data?.totalPages ?? 1) > 1 && (
              <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3 text-xs text-fg-3">
                Page {page} of {docs.data!.totalPages}
                <button className="btn-icon" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous">
                  <ChevronLeft size={14} />
                </button>
                <button className="btn-icon" disabled={page >= docs.data!.totalPages} onClick={() => setPage(page + 1)} aria-label="Next">
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
