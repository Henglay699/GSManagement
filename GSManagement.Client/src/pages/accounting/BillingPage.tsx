import { useCallback } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Receipt } from "lucide-react";
import Alert from "../../components/ui/Alert";
import EmptyState from "../../components/ui/EmptyState";
import MonthPicker from "../../components/ui/MonthPicker";
import PageHeader from "../../components/ui/PageHeader";
import { useAsync } from "../../hooks/useAsync";
import { useMonthParam } from "../../hooks/useMonthParam";
import { paths } from "../../lib/paths";
import { STAGE_TONE, fmtMoney, fmtMonth, monthParts, toMonth } from "../../lib/customs";
import { fetchBillingMonth } from "../../services/customsService";

/** Every client billed in a month, and where its month-end pack stands. */
export default function BillingPage() {
  const [month, setMonth] = useMonthParam();
  const data = useAsync(useCallback(() => fetchBillingMonth(month), [month]), "Could not load billing.");
  const { year, month: m } = monthParts(month);
  const clients = data.data?.clients ?? [];
  const toIssue = clients.reduce((a, c) => a + c.toIssue, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title="Client Billing"
        description={`The month-end pack for each client in ${fmtMonth(month)}: issue the documents, send the statements, record payments.`}
        actions={<MonthPicker year={year} month={m} onChange={(y, mm) => setMonth(toMonth(y, mm))} />}
      />
      {data.error && <Alert>{data.error}</Alert>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Clients", String(clients.length), `${clients.filter((c) => c.stage === "Paid").length} fully paid`, undefined],
          ["To issue", String(toIssue), "Declarations not invoiced", toIssue ? "warning" : undefined],
          ["Billed", fmtMoney(data.data?.billed), "Statements incl. VAT", "brand"],
          ["Outstanding", fmtMoney(data.data?.balance), `Received ${fmtMoney(data.data?.paid)}`, data.data?.balance ? "danger" : "success"],
        ].map(([label, value, hint, tone]) => (
          <div key={label} className="tile" data-tone={tone}>
            <span className="tile-label">{label}</span>
            <span className="tile-value">{value}</span>
            <span className="tile-hint">{hint}</span>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        {data.loading && !data.data ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-10" />
            ))}
          </div>
        ) : clients.length === 0 ? (
          <EmptyState icon={<Receipt size={32} />} title={`Nothing to bill in ${fmtMonth(month)}`}>
            Clients appear here once a declaration's invoice date falls in the month.
          </EmptyState>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Client</th>
                <th className="num">Declarations</th>
                <th className="num">ST-INV</th>
                <th className="num">STA-DN</th>
                <th className="num">Received</th>
                <th className="num">Balance</th>
                <th>Stage</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.clientId} className="cursor-pointer">
                  <td>
                    <Link to={paths.clientBilling(c.clientId, month)} className="block">
                      <div className="font-semibold text-fg">{c.clientName}</div>
                      {c.clientCode && <div className="text-[11px] text-fg-3">{c.clientCode}</div>}
                    </Link>
                  </td>
                  <td className="num">
                    {c.declarations}
                    {c.toIssue > 0 && <span className="ml-1 text-amber-600">({c.toIssue} to issue)</span>}
                  </td>
                  <td className="num">{fmtMoney(c.invoiceStatement)}</td>
                  <td className="num">{fmtMoney(c.debitNoteStatement)}</td>
                  <td className="num">{fmtMoney(c.paid)}</td>
                  <td className={`num font-semibold ${c.balance > 0 ? "text-fg" : "text-fg-3"}`}>{fmtMoney(c.balance)}</td>
                  <td>
                    <span className={`status-tag ${STAGE_TONE[c.stage]}`}>
                      <span className="dot" />
                      {c.stage}
                    </span>
                  </td>
                  <td>
                    <Link to={paths.clientBilling(c.clientId, month)} className="text-fg-3 hover:text-fg" aria-label="Open">
                      <ChevronRight size={16} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
