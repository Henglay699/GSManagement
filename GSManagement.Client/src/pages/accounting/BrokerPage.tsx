import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Landmark } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import MonthPicker from "../../components/ui/MonthPicker";
import PageHeader from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { useMonthParam } from "../../hooks/useMonthParam";
import { getErrorMessage } from "../../lib/api";
import { paths } from "../../lib/paths";
import { Permission } from "../../lib/permissions";
import { fmtDate, fmtMoney, fmtMonth, monthParts, toMonth, todayIso } from "../../lib/customs";
import { fetchBroker, payBroker } from "../../services/customsService";

/** Clear fees the customs broker (Chea) paid for us, and which have been paid back. */
export default function BrokerPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission(Permission.ManageAccounting);
  const [month, setMonth] = useMonthParam();
  const data = useAsync(useCallback(() => fetchBroker(month), [month]), "Could not load broker payments.");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [paidOn, setPaidOn] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { year, month: m } = monthParts(month);
  const rows = useMemo(() => data.data?.rows ?? [], [data.data]);
  const unpaid = rows.filter((r) => !r.brokerPaidOn);
  const pickedRows = rows.filter((r) => picked.has(r.declarationId));
  const pickedTotal = pickedRows.reduce((a, r) => a + r.clearFee, 0);
  const allPaid = pickedRows.length > 0 && pickedRows.every((r) => r.brokerPaidOn);

  async function apply(paid: boolean) {
    setBusy(true);
    setError(null);
    try {
      const n = await payBroker([...picked], paid ? paidOn : null);
      setNotice(paid ? `${n} clear fee${n === 1 ? "" : "s"} marked paid (${fmtMoney(pickedTotal)}).` : `${n} marked unpaid.`);
      setPicked(new Set());
      await data.reload();
    } catch (err) {
      setError(getErrorMessage(err, "Could not update the payments."));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: number) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title="Broker Payments"
        description={`Clear fees the customs broker paid on our behalf for declarations invoiced in ${fmtMonth(month)}.`}
        actions={<MonthPicker year={year} month={m} onChange={(y, mm) => { setMonth(toMonth(y, mm)); setPicked(new Set()); }} />}
      />
      {notice && <Alert tone="success">{notice}</Alert>}
      {(error || data.error) && <Alert>{error ?? data.error}</Alert>}

      <div className="grid grid-cols-3 gap-3">
        {[
          ["Owed for the month", fmtMoney(data.data?.owed), `${rows.length} declarations`, undefined],
          ["Paid back", fmtMoney(data.data?.paid), `${rows.length - unpaid.length} paid`, "success"],
          ["Outstanding", fmtMoney(data.data?.outstanding), `${unpaid.length} not yet paid`, data.data?.outstanding ? "warning" : undefined],
        ].map(([label, value, hint, tone]) => (
          <div key={label} className="tile" data-tone={tone}>
            <span className="tile-label">{label}</span>
            <span className="tile-value">{value}</span>
            <span className="tile-hint">{hint}</span>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        {canManage && picked.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-inset px-5 py-3 text-xs">
            <span className="font-semibold text-fg">
              {picked.size} selected · {fmtMoney(pickedTotal)}
            </span>
            {!allPaid && (
              <>
                <input className="input w-40" type="date" max={todayIso()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                <button className="btn btn-primary" disabled={busy} onClick={() => apply(true)}>
                  Mark paid
                </button>
              </>
            )}
            <button className="btn btn-secondary" disabled={busy} onClick={() => apply(false)}>
              Mark unpaid
            </button>
          </div>
        )}
        {rows.length === 0 ? (
          <EmptyState icon={<Landmark size={32} />} title="No clear fees this month">
            Enter the broker's clear fee as a cost on each declaration's charge sheet.
          </EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                {canManage && (
                  <th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all unpaid"
                      checked={unpaid.length > 0 && unpaid.every((r) => picked.has(r.declarationId))}
                      onChange={(e) => setPicked(e.target.checked ? new Set(unpaid.map((r) => r.declarationId)) : new Set())}
                    />
                  </th>
                )}
                <th>Declaration</th>
                <th>Date</th>
                <th>Port</th>
                <th>Client</th>
                <th>Job</th>
                <th className="num">Clear fee</th>
                <th>Paid back</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.declarationId}>
                  {canManage && (
                    <td>
                      <input type="checkbox" checked={picked.has(r.declarationId)} onChange={() => toggle(r.declarationId)} aria-label={`Select ${r.declarationNo}`} />
                    </td>
                  )}
                  <td className="font-semibold text-fg">{r.declarationNo}</td>
                  <td>{fmtDate(r.declarationDate)}</td>
                  <td>{r.portCode ?? "—"}</td>
                  <td>{r.clientCode ?? r.clientName}</td>
                  <td>
                    <Link to={paths.shipmentDetail(r.shipmentId)} className="text-indigo-600 hover:underline dark:text-indigo-400">
                      {r.jobNo}
                    </Link>
                  </td>
                  <td className="num font-medium">{fmtMoney(r.clearFee)}</td>
                  <td>{r.brokerPaidOn ? <span className="status-tag paid">{fmtDate(r.brokerPaidOn)}</span> : <span className="status-tag pending">Not yet paid</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
