import type { ReactNode } from "react";
import logo from "../../assets/logo.png";
import { PAYMENT_LABEL, fmtDate, fmtKhr, fmtMoney, fmtMonth, fmtQty } from "../../lib/customs";
import { countryName } from "../../lib/countries";
import type { BillingDocument, ClientBilling, CompanyProfile, Receipt, Statement } from "../../types/customs";

// Printed documents, in fixed print colours (the .pd-* rules in index.css). On screen each one
// shows as an A4 sheet; when printed, every sheet starts on a new page.

const TITLES: Record<BillingDocument["type"], { en: string; km: string }> = {
  TaxInvoice: { en: "Tax Invoice", km: "វិក្កយបត្រអាករ" },
  Disbursement: { en: "Disbursement", km: "វិក្កយបត្រចំណាយជំនួស" },
  DebitNote: { en: "Debit Note", km: "កំណត់ត្រាឥណពន្ធ" },
};

function Letterhead({ company, title, sub, right }: { company?: CompanyProfile | null; title: string; sub?: string; right: ReactNode }) {
  return (
    <div className="pd-head">
      <div className="pd-brand">
        <img src={logo} alt="" />
        <div>
          {company?.nameKm && <div className="pd-legal" style={{ fontSize: "9pt", color: "#0f172a" }}>{company.nameKm}</div>}
          <div className="pd-company">{company?.nameEn ?? "Grateful Solutions (Cambodia) Co., Ltd."}</div>
          <div className="pd-legal">
            {company?.vatTin && <>VATTIN {company.vatTin} · </>}
            {company?.phone}
          </div>
          {company?.addressEn && <div className="pd-legal" style={{ maxWidth: "95mm" }}>{company.addressEn}</div>}
        </div>
      </div>
      <div className="pd-title">
        <h1>{title}</h1>
        {sub && <div style={{ fontSize: "10pt", color: "#0f172a" }}>{sub}</div>}
        {right}
      </div>
    </div>
  );
}

export function Sheet({ children, voided }: { children: ReactNode; voided?: boolean }) {
  return (
    <div className="paper pd relative">
      {voided && <div className="paper-void">VOID</div>}
      {children}
    </div>
  );
}

/** A tax invoice (bilingual, with KHR at the document's rate), disbursement or debit note. */
export function DocumentPaper({ doc, company }: { doc: BillingDocument; company?: CompanyProfile | null }) {
  const t = TITLES[doc.type];
  const tax = doc.type === "TaxInvoice";
  const s = doc.shipment;
  return (
    <Sheet voided={doc.status === "Void"}>
      <Letterhead
        company={company}
        title={tax ? `${t.km} · ${t.en}` : t.en}
        right={
          <>
            <div>No. <strong style={{ color: "#0f172a" }}>{doc.docNo}</strong></div>
            <div>Date {fmtDate(doc.docDate)}</div>
          </>
        }
      />

      <dl className="pd-meta" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
        <div>
          <dt>{tax ? "Customer · អតិថិជន" : "Bill to"}</dt>
          <dd>
            {doc.billToNameKm && <div>{doc.billToNameKm}</div>}
            <div>{doc.billToName}</div>
            {doc.billToAddress && <div style={{ fontWeight: 400 }}>{doc.billToAddress}</div>}
            {doc.billToVatTin && <div style={{ fontWeight: 400 }}>VATTIN {doc.billToVatTin}</div>}
          </dd>
        </div>
        <div>
          <dt>Shipment</dt>
          <dd style={{ fontWeight: 400 }}>
            {doc.jobNo && <div><strong>{doc.jobNo}</strong>{doc.declarationNo ? ` · Decl. ${doc.declarationNo}` : ""}</div>}
            {!doc.jobNo && doc.reference && <div>{doc.reference}</div>}
            {(s?.shipper || s?.consignee) && <div>{[s.shipper, s.consignee].filter(Boolean).join(" → ")}</div>}
            {(s?.hblNo || s?.bookingNo) && <div>B/L {[s.hblNo, s.bookingNo].filter(Boolean).join(" / ")}</div>}
            {(s?.vessel || s?.containers) && <div>{[s.vessel, s.containers].filter(Boolean).join(" · ")}</div>}
            {(s?.origin || s?.destination) && <div>{countryName(s.origin) || "—"} → {countryName(s.destination) || "—"}</div>}
            {s && (s.quantity || s.grossWeightKg || s.cbm) && (
              <div>
                {[s.quantity ? `${fmtQty(s.quantity)} ${(s.quantityUnit ?? "pkgs").toLowerCase()}` : null, s.grossWeightKg ? `${fmtQty(s.grossWeightKg)} kg` : null, s.cbm ? `${fmtQty(s.cbm)} CBM` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
          </dd>
        </div>
      </dl>

      <table className="pd-table">
        <thead>
          <tr>
            <th style={{ width: "6%" }}>No.</th>
            <th>Description{tax ? " · បរិយាយ" : ""}</th>
            <th className="num" style={{ width: "9%" }}>Qty</th>
            <th className="num" style={{ width: "14%" }}>Unit price</th>
            <th className="num" style={{ width: "15%" }}>Amount (USD)</th>
            <th style={{ width: "13%" }}>Mark</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.lineNo}>
              <td>{l.lineNo}</td>
              <td>{l.description}</td>
              <td className="num">{fmtQty(l.quantity)}{l.unit ? ` ${l.unit}` : ""}</td>
              <td className="num">{fmtMoney(l.unitPrice)}</td>
              <td className="num">{fmtMoney(l.amount)}</td>
              <td>{l.mark ?? ""}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {tax && (
            <>
              <tr>
                <td colSpan={4}>Sub-total · សរុប</td>
                <td className="num">{fmtMoney(doc.subtotal)}</td>
                <td className="num">{fmtKhr(doc.subtotal, doc.exchangeRate)} ៛</td>
              </tr>
              <tr>
                <td colSpan={4}>VAT {doc.vatPercent}% · អាករលើតម្លៃបន្ថែម</td>
                <td className="num">{fmtMoney(doc.vat)}</td>
                <td className="num">{fmtKhr(doc.vat, doc.exchangeRate)} ៛</td>
              </tr>
            </>
          )}
          <tr>
            <td colSpan={4}>Total{tax ? " · សរុបរួម" : ""}</td>
            <td className="num">{fmtMoney(doc.total)}</td>
            <td className="num">{tax ? `${fmtKhr(doc.total, doc.exchangeRate)} ៛` : ""}</td>
          </tr>
        </tfoot>
      </table>
      {tax && <p className="pd-sub" style={{ marginTop: 4 }}>Exchange rate 1 USD = {doc.exchangeRate.toLocaleString()} KHR</p>}
      {doc.notes && <p style={{ marginTop: 8 }}>{doc.notes}</p>}
      {company?.bankAccountNo && (
        <p className="pd-sub" style={{ marginTop: 10 }}>
          Please pay to {company.bankAccountName} · {company.bankName} · A/C {company.bankAccountNo}
        </p>
      )}
      {doc.status === "Void" && <p className="pd-bad" style={{ marginTop: 8 }}>Voided: {doc.voidReason}</p>}

      <div className="pd-signatures">
        <div>
          <div className="pd-sign-line" />
          <div className="pd-sign-role">Customer's signature</div>
          <div className="pd-sign-hint">ហត្ថលេខាអតិថិជន</div>
        </div>
        <div>
          <div className="pd-sign-line" />
          <div className="pd-sign-role">Authorised signature</div>
          <div className="pd-sign-hint">{company?.nameEn}</div>
        </div>
      </div>
    </Sheet>
  );
}

/** Official receipt for a payment against a statement. */
export function ReceiptPaper({ receipt, company }: { receipt: Receipt; company?: CompanyProfile | null }) {
  return (
    <Sheet voided={receipt.status === "Void"}>
      <Letterhead
        company={company}
        title="Official Receipt"
        sub="បង្កាន់ដៃទទួលប្រាក់"
        right={
          <>
            <div>No. <strong style={{ color: "#0f172a" }}>{receipt.receiptNo}</strong></div>
            <div>Date {fmtDate(receipt.receiptDate)}</div>
          </>
        }
      />
      <dl className="pd-meta" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div><dt>Received from</dt><dd>{receipt.clientName}</dd></div>
        <div><dt>For</dt><dd>{receipt.kind === "Invoice" ? "ST-INV · Invoices & disbursements" : "STA-DN · Debit notes"}, {fmtMonth(receipt.periodMonth)}</dd></div>
        <div><dt>Amount</dt><dd style={{ fontSize: "14pt" }}>USD {fmtMoney(receipt.amount)}</dd></div>
        <div><dt>Paid by</dt><dd>{PAYMENT_LABEL[receipt.method]}{receipt.paymentRef ? ` · ${receipt.paymentRef}` : ""}</dd></div>
      </dl>
      <p style={{ padding: "8px 10px", border: "1px solid #cbd5e1", fontStyle: "italic" }}>{receipt.amountInWords}</p>
      {receipt.note && <p style={{ marginTop: 8 }}>{receipt.note}</p>}
      {receipt.status === "Void" && <p className="pd-bad" style={{ marginTop: 8 }}>Voided: {receipt.voidReason}</p>}
      <div className="pd-signatures">
        <div><div className="pd-sign-line" /><div className="pd-sign-role">Received by</div><div className="pd-sign-hint">Accounting</div></div>
        <div><div className="pd-sign-line" /><div className="pd-sign-role">Paid by</div><div className="pd-sign-hint">{receipt.clientName}</div></div>
      </div>
    </Sheet>
  );
}

/** A client's statement for the month: its documents and what has been paid. */
export function StatementPaper({ billing, statement, company }: { billing: ClientBilling; statement: Statement; company?: CompanyProfile | null }) {
  const docs = billing.documents.filter(
    (d) => d.status === "Issued" && (statement.kind === "DebitNote" ? d.type === "DebitNote" : d.type !== "DebitNote"),
  );
  const receipts = billing.receipts.filter((r) => r.status === "Issued" && r.kind === statement.kind);
  return (
    <Sheet>
      <Letterhead
        company={company}
        title={statement.kind === "Invoice" ? "Statement · ST-INV" : "Statement · STA-DN"}
        sub={fmtMonth(billing.month)}
        right={<div>{billing.clientName}</div>}
      />
      <table className="pd-table" style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Document</th>
            <th>For</th>
            <th className="num">Amount (USD)</th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td>{fmtDate(d.docDate)}</td>
              <td>{d.docNo}</td>
              <td>{d.jobNo ? `${d.jobNo} · Decl. ${d.declarationNo}` : d.reference}</td>
              <td className="num">{fmtMoney(d.total)}</td>
            </tr>
          ))}
          {receipts.map((r) => (
            <tr key={`r${r.id}`}>
              <td>{fmtDate(r.receiptDate)}</td>
              <td>{r.receiptNo}</td>
              <td>Payment received</td>
              <td className="num">-{fmtMoney(r.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={3}>Total billed</td><td className="num">{fmtMoney(statement.total)}</td></tr>
          <tr><td colSpan={3}>Balance due</td><td className="num">{fmtMoney(statement.balance)}</td></tr>
        </tfoot>
      </table>
      {company?.bankAccountNo && (
        <p className="pd-sub" style={{ marginTop: 10 }}>
          Please pay to {company.bankAccountName} · {company.bankName} · A/C {company.bankAccountNo}
        </p>
      )}
    </Sheet>
  );
}
