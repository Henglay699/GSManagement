import { useCallback, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import Alert from "../../components/ui/Alert";
import { DocumentPaper, ReceiptPaper, StatementPaper } from "../../components/customs/BillingPapers";
import { useAsync } from "../../hooks/useAsync";
import { paths } from "../../lib/paths";
import { fileSlug, printDocument } from "../../lib/print";
import { DOC_LABEL, fmtMonth } from "../../lib/customs";
import { fetchCompany, fetchDocument, fetchMonthPack, fetchReceipt } from "../../services/customsService";

function Bar({ back, title, fileTitle, children }: { back: string; title: string; fileTitle: string; children?: React.ReactNode }) {
  return (
    <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <Link to={back} className="btn btn-ghost">
        <ArrowLeft size={14} /> Back
      </Link>
      <span className="text-sm font-semibold text-fg">{title}</span>
      <div className="flex items-center gap-2">
        {children}
        <button className="btn btn-primary" onClick={() => printDocument(fileTitle)}>
          <Printer size={14} /> Print / Save PDF
        </button>
      </div>
    </div>
  );
}

const Loading = () => (
  <div className="flex items-center justify-center gap-2 py-24 text-xs text-fg-3">
    <Loader2 size={18} className="animate-spin text-indigo-600" /> Preparing…
  </div>
);

export function DocumentPrintPage() {
  const id = Number(useParams().id);
  const data = useAsync(useCallback(() => Promise.all([fetchDocument(id), fetchCompany()]), [id]), "Could not load the document.");
  if (data.error) return <Alert>{data.error}</Alert>;
  if (!data.data) return <Loading />;
  const [doc, company] = data.data;
  return (
    <div>
      <Bar
        back={paths.clientBilling(doc.clientId, doc.docDate.slice(0, 7))}
        title={`${DOC_LABEL[doc.type]} ${doc.docNo}${doc.status === "Void" ? " (void)" : ""}`}
        fileTitle={fileSlug(`${doc.docNo} ${doc.billToName}`)}
      >
        {doc.shipmentId && (
          <Link to={paths.shipmentDetail(doc.shipmentId)} className="btn btn-secondary">
            {doc.jobNo}
          </Link>
        )}
      </Bar>
      <DocumentPaper doc={doc} company={company} />
    </div>
  );
}

export function ReceiptPrintPage() {
  const id = Number(useParams().id);
  const data = useAsync(useCallback(() => Promise.all([fetchReceipt(id), fetchCompany()]), [id]), "Could not load the receipt.");
  if (data.error) return <Alert>{data.error}</Alert>;
  if (!data.data) return <Loading />;
  const [receipt, company] = data.data;
  return (
    <div>
      <Bar back={paths.clientBilling(receipt.clientId, receipt.periodMonth)} title={`Receipt ${receipt.receiptNo}`} fileTitle={fileSlug(`${receipt.receiptNo} ${receipt.clientName}`)} />
      <ReceiptPaper receipt={receipt} company={company} />
    </div>
  );
}

/** Everything for the client's month, in order: each shipment's documents, the statements, the receipts. */
export function MonthPackPrintPage() {
  const clientId = Number(useParams().clientId);
  const [params] = useSearchParams();
  const month = params.get("month") ?? "";
  const [parts, setParts] = useState({ documents: true, statements: true, receipts: true });
  const data = useAsync(useCallback(() => fetchMonthPack(clientId, month), [clientId, month]), "Could not load the month pack.");
  if (data.error) return <Alert>{data.error}</Alert>;
  if (!data.data) return <Loading />;
  const pack = data.data;
  const b = pack.billing;
  return (
    <div>
      <Bar back={paths.clientBilling(clientId, month)} title={`${b.clientName} · ${fmtMonth(month)}`} fileTitle={fileSlug(`${b.clientCode ?? b.clientName} ${month} pack`)}>
        {(Object.keys(parts) as (keyof typeof parts)[]).map((k) => (
          <label key={k} className="flex items-center gap-1.5 text-xs capitalize text-fg-2">
            <input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} /> {k}
          </label>
        ))}
      </Bar>
      {parts.documents && pack.documents.map((d) => <DocumentPaper key={d.id} doc={d} company={pack.company} />)}
      {parts.statements && b.statements.filter((s) => s.total > 0).map((s) => <StatementPaper key={s.kind} billing={b} statement={s} company={pack.company} />)}
      {parts.receipts && b.receipts.filter((r) => r.status === "Issued").map((r) => <ReceiptPaper key={r.id} receipt={r} company={pack.company} />)}
    </div>
  );
}
