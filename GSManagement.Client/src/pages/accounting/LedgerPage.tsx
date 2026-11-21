import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Download, Search } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import MonthPicker from "../../components/ui/MonthPicker";
import PageHeader from "../../components/ui/PageHeader";
import { useMonthParam } from "../../hooks/useMonthParam";
import { useAsync } from "../../hooks/useAsync";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { fmtDate, fmtMoney, fmtMonth, monthParts, toMonth } from "../../lib/customs";
import { exportLedger, fetchLedger } from "../../services/customsService";

/**
 * The monthly accountant sheet: one row per customs declaration of the month (by invoice date),
 * its costs, what was billed and the net profit. Revenue in italics is not invoiced yet.
 */
export default function LedgerPage() {
  const [month, setMonth] = useMonthParam();
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [error, setError] = useState<string | null>(null);
  const ledger = useAsync(useCallback(() => fetchLedger(month, undefined, debounced || undefined), [month, debounced]), "Could not load the ledger.");
  const { year, month: m } = monthParts(month);
  const t = ledger.data?.totals;
  const rows = ledger.data?.rows ?? [];

  return (
    <div className="mx-auto max-w-[96rem] space-y-5">
      <PageHeader
        title="Monthly Ledger"
        description={`Every customs declaration invoiced in ${fmtMonth(month)}. Net profit = (INV + DIS + DN) − (clear fee + THC + CM + other pay); VAT is passed through.`}
        actions={
          <>
            <MonthPicker year={year} month={m} onChange={(y, mm) => setMonth(toMonth(y, mm))} />
            <button className="btn btn-secondary" onClick={() => exportLedger(month).catch((e) => setError(getErrorMessage(e, "Could not export.")))}>
              <Download size={14} /> Excel
            </button>
          </>
        }
      />
      {(error || ledger.error) && <Alert>{error ?? ledger.error}</Alert>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["Declarations", t ? String(t.declarations) : "—", t?.notInvoiced ? `${t.notInvoiced} not invoiced` : "All invoiced", t?.notInvoiced ? "warning" : undefined],
          ["INV revenue", fmtMoney(t?.invRevenue), `VAT ${fmtMoney(t?.vat)}`, undefined],
          ["DIS + DN", fmtMoney(t ? t.disTotal + t.dnTotal : null), `DIS ${fmtMoney(t?.disTotal)} · DN ${fmtMoney(t?.dnTotal)}`, undefined],
          ["Costs", fmtMoney(t ? t.clearFee + t.thc + t.otherPay + t.commission : null), `Clear fee ${fmtMoney(t?.clearFee)} · THC ${fmtMoney(t?.thc)}`, undefined],
          ["Net profit", fmtMoney(t?.netProfit), "This month", t && t.netProfit < 0 ? "danger" : "success"],
          ["Owed to broker", fmtMoney(t?.brokerOutstanding), "Clear fees not paid back", t?.brokerOutstanding ? "warning" : undefined],
        ].map(([label, value, hint, tone]) => (
          <div key={label} className="tile" data-tone={tone}>
            <span className="tile-label">{label}</span>
            <span className="tile-value">{value}</span>
            <span className="tile-hint">{hint}</span>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line p-4">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input className="input w-72 pl-8" placeholder="Declaration, job, client or B/L" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Link to={paths.brokerPayments(month)} className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            Broker payments →
          </Link>
        </div>
        {ledger.loading && !ledger.data ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-8" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<BookOpen size={32} />} title={`No declarations in ${fmtMonth(month)}`}>
            Declarations appear here in the month of their invoice date (the next working day after they are lodged).
          </EmptyState>
        ) : (
          <div className="max-h-[68vh] overflow-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Declare</th>
                  <th>Port</th>
                  <th>Client</th>
                  <th>Job</th>
                  <th>INV / DIS / DN</th>
                  <th>Inv. date</th>
                  <th className="num">Rate</th>
                  <th className="num">Clear fee</th>
                  <th className="num">THC</th>
                  <th className="num">Other</th>
                  <th className="num">CM</th>
                  <th className="num">INV</th>
                  <th className="num">VAT</th>
                  <th className="num">DIS</th>
                  <th className="num">DN</th>
                  <th className="num">Net profit</th>
                  <th>Broker</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.declarationId}>
                    <td>
                      <div className="font-semibold text-fg">{r.declarationNo}</div>
                      <div className="text-[11px] text-fg-3">{fmtDate(r.declarationDate)}</div>
                    </td>
                    <td title={r.portName ?? undefined}>{r.portCode ?? "—"}</td>
                    <td className="max-w-48 truncate" title={r.clientName}>
                      {r.clientCode ?? r.clientName}
                    </td>
                    <td>
                      <Link to={paths.shipmentDetail(r.shipmentId)} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                        {r.jobNo}
                      </Link>
                    </td>
                    <td className="text-[11px]">
                      {r.invoiced ? (
                        <span className="text-fg-2">{[r.invNo, r.disNo, r.dnNo].filter(Boolean).join(" · ")}</span>
                      ) : (
                        <span className="status-tag pending">To issue</span>
                      )}
                    </td>
                    <td>{fmtDate(r.billingDate)}</td>
                    <td className="num">{r.exchangeRate.toLocaleString()}</td>
                    <td className="num">{fmtMoney(r.clearFee)}</td>
                    <td className="num">{fmtMoney(r.thc)}</td>
                    <td className="num">{fmtMoney(r.otherPay)}</td>
                    <td className="num">{fmtMoney(r.commission)}</td>
                    <td className={`num ${r.invoiced ? "" : "italic text-fg-3"}`}>{fmtMoney(r.invRevenue)}</td>
                    <td className={`num ${r.invoiced ? "" : "italic text-fg-3"}`}>{fmtMoney(r.vat)}</td>
                    <td className={`num ${r.invoiced ? "" : "italic text-fg-3"}`}>{fmtMoney(r.disTotal)}</td>
                    <td className={`num ${r.invoiced ? "" : "italic text-fg-3"}`}>{fmtMoney(r.dnTotal)}</td>
                    <td className={`num font-semibold ${r.netProfit < 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"}`}>{fmtMoney(r.netProfit)}</td>
                    <td>
                      {r.clearFee === 0 ? (
                        <span className="text-fg-3">N/A</span>
                      ) : (
                        <span className={`status-tag ${r.brokerPaidOn ? "paid" : "pending"}`}>{r.brokerPaidOn ? "Paid" : "Not yet"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {t && (
                <tfoot>
                  <tr className="sticky bottom-0 bg-subtle text-xs font-bold text-fg">
                    <td className="px-4 py-3" colSpan={7}>
                      Total · {t.declarations} declarations
                    </td>
                    {[t.clearFee, t.thc, t.otherPay, t.commission, t.invRevenue, t.vat, t.disTotal, t.dnTotal, t.netProfit].map((v, i) => (
                      <td key={i} className="num px-4 py-3">
                        {fmtMoney(v)}
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
