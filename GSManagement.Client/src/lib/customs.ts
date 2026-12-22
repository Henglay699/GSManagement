import type { BillingDocType, BillingStage, CdcCategory, CdcCondition, ChargeCategory, PaymentMethod } from "../types/customs";

// Display rules for the customs, CDC and accounting pages. Totals are always computed by the
// API; the helpers here only preview while a form is being edited.

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const lineAmount = (qty: number, price: number) => round2(qty * price);

/** "1,234.50". */
export const fmtMoney = (v?: number | null) =>
  v == null ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "$1,234.50", "-$12.00". */
export const fmtUsd = (v?: number | null) => (v == null ? "—" : `${v < 0 ? "-" : ""}$${fmtMoney(Math.abs(v))}`);

/** Whole riel: "5,061,750". */
export const fmtKhr = (usd: number, rate: number) => Math.round(usd * rate).toLocaleString("en-US");

export const fmtQty = (v?: number | null) =>
  v == null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 3 });

/** "2026-11" for today (local). */
export const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const monthParts = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return { year: y, month: m };
};
export const toMonth = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
export const fmtMonth = (month: string) => {
  const { year, month: m } = monthParts(month);
  return new Date(year, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

/** "23 Nov 2026" for YYYY-MM-DD. */
export const fmtDate = (date?: string | null) => {
  if (!date) return "—";
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** How each line of a charge sheet is billed. */
export const CATEGORIES: { value: ChargeCategory; label: string; short: string; billed: boolean; doc?: BillingDocType; hint: string }[] = [
  { value: "Service", label: "Service · tax invoice", short: "Service", billed: true, doc: "TaxInvoice", hint: "GS's own fee, VAT added" },
  { value: "Reimbursement", label: "Reimbursement · disbursement", short: "Reimb.", billed: true, doc: "Disbursement", hint: "Paid for the client against a receipt" },
  { value: "DebitNote", label: "Debit note", short: "Debit note", billed: true, doc: "DebitNote", hint: "Trucking, permits and other re-billed costs" },
  { value: "BrokerFee", label: "Clear fee (broker)", short: "Clear fee", billed: false, hint: "Paid by the customs broker for us" },
  { value: "Thc", label: "THC / HBL", short: "THC", billed: false, hint: "Paid to the shipping line" },
  { value: "OtherCost", label: "Other cost", short: "Other", billed: false, hint: "Any other cost of the declaration" },
];
export const isBilled = (c: ChargeCategory) => CATEGORIES.find((x) => x.value === c)?.billed ?? false;
export const categoryLabel = (c: ChargeCategory) => CATEGORIES.find((x) => x.value === c)?.label ?? c;

export const DOC_LABEL: Record<BillingDocType, string> = {
  TaxInvoice: "Tax invoice",
  Disbursement: "Disbursement",
  DebitNote: "Debit note",
};
export const DOC_SHORT: Record<BillingDocType, string> = { TaxInvoice: "INV", Disbursement: "DIS", DebitNote: "DN" };

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { Cash: "Cash", BankTransfer: "Bank transfer", Cheque: "Cheque" };

/** In numeral order: the numeral starts each CDC item no. (I-1, II-1…); code is customs' template code. */
export const CDC_CATEGORIES: { value: CdcCategory; label: string; roman: string; code: string }[] = [
  { value: "Machinery", label: "Machinery & equipment", roman: "I", code: "MACH_EQUP" },
  { value: "RawMaterial", label: "Raw materials", roman: "II", code: "RAW" },
  { value: "Accessory", label: "Accessories", roman: "III", code: "ACC" },
  { value: "ConstructionMaterial", label: "Construction materials", roman: "IV", code: "CONS_MATR" },
  { value: "ChemicalMaterial", label: "Chemical materials", roman: "V", code: "CHEM_MATR" },
  { value: "Other", label: "Others", roman: "VI", code: "OTHERS" },
];
export const cdcCategoryLabel = (c: CdcCategory) => CDC_CATEGORIES.find((x) => x.value === c)?.label ?? c;

export const CONDITION_TONE: Record<CdcCondition, string> = { OK: "paid", CHECK: "pending", OVER: "exception" };
export const CONDITION_LABEL: Record<CdcCondition, string> = { OK: "OK", CHECK: "Under 50%", OVER: "Over-imported" };

export const STAGE_TONE: Record<BillingStage, string> = {
  "Not invoiced": "neutral",
  "To issue": "pending",
  "Awaiting payment": "progress",
  "Partly paid": "leave",
  Paid: "paid",
};

export const CONTAINER_SIZES = ["20GP", "40GP", "40HQ", "45HQ", "20RF", "40RF"];

/**
 * Rows pasted from Excel (tab-separated): Description, HS code, Qty, Unit, Unit price.
 * A header row and blank rows are skipped; numbers may carry thousands separators.
 */
export function parsePastedLines(text: string) {
  const num = (s?: string) => {
    const v = Number((s ?? "").replace(/[^0-9.-]/g, ""));
    return Number.isFinite(v) ? v : 0;
  };
  return text
    .split(/\r?\n/)
    .map((row) => row.split("\t").map((c) => c.trim()))
    .filter((cells) => cells.some((c) => c !== ""))
    .filter((cells) => !/^(description|item|desc)/i.test(cells[0] ?? ""))
    .map((cells) => {
      // A single column of text is just descriptions.
      if (cells.length === 1) return { description: cells[0], hsCode: "", quantity: "", unit: "", unitPrice: "" };
      return {
        description: cells[0] ?? "",
        hsCode: cells[1] ?? "",
        quantity: String(num(cells[2])),
        unit: cells[3] ?? "",
        unitPrice: String(num(cells[4])),
      };
    });
}
