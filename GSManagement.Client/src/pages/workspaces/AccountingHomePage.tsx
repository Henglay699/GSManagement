import { useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, CheckCircle2, FileText, Landmark, Receipt } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import MonthPicker from "../../components/ui/MonthPicker";
import PageHeader from "../../components/ui/PageHeader";
import StatCard from "../../components/ui/StatCard";
import { useAsync } from "../../hooks/useAsync";
import { useMonthParam } from "../../hooks/useMonthParam";
import { paths } from "../../lib/paths";
import { STAGE_TONE, fmtDate, fmtMoney, fmtMonth, monthParts, toMonth } from "../../lib/customs";
import { fetchBillingMonth, fetchLedger } from "../../services/customsService";

/**
 * The Accounting workspace home for a month: revenue and profit, what is billed and
 * collected, declarations still to invoice, clients waiting on a document or a payment, and
 * what is owed to the broker.
 */
export default function AccountingHomePage() {
  const [month, setMonth] = useMonthParam();
  const navigate = useNavigate();
  const { year, month: m } = monthParts(month);
  const ledger = useAsync(useCallback(() => fetchLedger(month), [month]), "Could not load the ledger.");
  const billing = useAsync(useCallback(() => fetchBillingMonth(month), [month]), "Could not load billing.");
  const t = ledger.data?.totals;
  const b = billing.data;
  const loadingL = ledger.loading && !ledger.data;
  const loadingB = billing.loading && !billing.data;
  const notInvoiced = (ledger.data?.rows ?? []).filter((r) => !r.invoiced);
  const waiting = (b?.clients ?? []).filter((c) => c.stage !== "Paid").sort((x, y) => y.balance - x.balance);

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <PageHeader
        title="Accounting"
        description={`${fmtMonth(month)} at a glance: what was earned, billed and collected, and what still needs doing.`}
        actions={<MonthPicker year={year} month={m} onChange={(y, mm) => setMonth(toMonth(y, mm))} />}
      />
      {(ledger.error || billing.error) && <Alert>{ledger.error ?? billing.error}</Alert>}

      <section className="space-y-3">
        <h2 className="section-label">Earned</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Declarations" value={t?.declarations ?? 0} hint={t?.notInvoiced ? `${t.notInvoiced} not invoiced` : "All invoiced"} tone={t?.notInvoiced ? "warning" : "default"} loading={loadingL} onClick={() => navigate(paths.ledger(month))} />
          <StatCard label="Service revenue" value={fmtMoney(t?.invRevenue ?? 0)} hint={`VAT ${fmtMoney(t?.vat ?? 0)}`} tone="brand" loading={loadingL} />
          <StatCard label="Disbursement + DN" value={fmtMoney((t?.disTotal ?? 0) + (t?.dnTotal ?? 0))} hint="Passed on at cost" loading={loadingL} />
          <StatCard label="Net profit" value={fmtMoney(t?.netProfit ?? 0)} hint="After clear fee, THC, CM and other costs" tone={(t?.netProfit ?? 0) < 0 ? "danger" : "success"} loading={loadingL} />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-label">Billed & collected</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Billed" value={fmtMoney(b?.billed ?? 0)} hint={`${b?.clients.length ?? 0} clients`} loading={loadingB} onClick={() => navigate(paths.billing(month))} />
          <StatCard label="Collected" value={fmtMoney(b?.paid ?? 0)} tone="success" loading={loadingB} />
          <StatCard label="Outstanding" value={fmtMoney(b?.balance ?? 0)} tone={(b?.balance ?? 0) > 0 ? "warning" : "default"} loading={loadingB} onClick={() => navigate(paths.billing(month))} />
          <StatCard label="Owed to broker" value={fmtMoney(t?.brokerOutstanding ?? 0)} tone={(t?.brokerOutstanding ?? 0) > 0 ? "danger" : "default"} loading={loadingL} onClick={() => navigate(paths.brokerPayments(month))} />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="card-header">
            <h2 className="card-title flex items-center gap-2">
              <FileText size={16} className="text-amber-500" /> To invoice
              {notInvoiced.length > 0 && <span className="status-tag pending">{notInvoiced.length}</span>}
            </h2>
            <Link to={paths.ledger(month)} className="flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Ledger <ArrowRight size={12} />
            </Link>
          </div>
          {loadingL ? (
            <div className="h-40 animate-pulse bg-subtle" />
          ) : notInvoiced.length === 0 ? (
            <EmptyState icon={<CheckCircle2 size={28} className="text-emerald-500" />} title="Every declaration is invoiced" />
          ) : (
            <ul className="divide-y divide-line">
              {notInvoiced.slice(0, 8).map((r) => (
                <li key={r.declarationId}>
                  <Link to={paths.shipmentDetail(r.shipmentId)} className="flex items-center gap-3 px-5 py-3 hover:bg-subtle">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-fg">
                        {r.clientName} · {r.declarationNo}
                      </span>
                      <span className="block text-xs text-fg-3">
                        {r.jobNo} · invoice date {fmtDate(r.billingDate)}
                      </span>
                    </span>
                    <ArrowRight size={14} className="text-fg-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="card-header">
            <h2 className="card-title flex items-center gap-2">
              <Receipt size={16} className="text-indigo-600" /> Clients to follow up
            </h2>
            <Link to={paths.billing(month)} className="flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Client Billing <ArrowRight size={12} />
            </Link>
          </div>
          {loadingB ? (
            <div className="h-40 animate-pulse bg-subtle" />
          ) : waiting.length === 0 ? (
            <EmptyState icon={<CheckCircle2 size={28} className="text-emerald-500" />} title="Every client is paid up" />
          ) : (
            <ul className="divide-y divide-line">
              {waiting.slice(0, 8).map((c) => (
                <li key={c.clientId}>
                  <Link to={paths.clientBilling(c.clientId, month)} className="flex items-center gap-3 px-5 py-3 hover:bg-subtle">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-fg">{c.clientName}</span>
                      <span className="block text-xs text-fg-3">
                        {c.declarations} declaration{c.declarations === 1 ? "" : "s"} · balance {fmtMoney(c.balance)}
                      </span>
                    </span>
                    <span className={`status-tag ${STAGE_TONE[c.stage]}`}>{c.stage}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link to={paths.accountingDocuments} className="btn btn-secondary">
          <FileText size={14} /> Documents & receipts
        </Link>
        <Link to={paths.ledger(month)} className="btn btn-secondary">
          <BookOpen size={14} /> Monthly ledger
        </Link>
        <Link to={paths.brokerPayments(month)} className="btn btn-secondary">
          <Landmark size={14} /> Broker payments
        </Link>
      </div>
    </div>
  );
}
