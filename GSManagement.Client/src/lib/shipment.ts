import type {
  ClearanceStatus,
  ClearedBy,
  ClientPaperType,
  DocumentType,
  FreightMethod,
  LoadType,
  PermitStatus,
  ShipmentDirection,
  ShipmentStatus,
} from "../types/shipment";

// Choices and labels of the Shipping Plans, as in the GS prototype.

/** Freight methods: in full in the dropdown, short in the header ("By Sea"). */
export const FREIGHT: { value: FreightMethod; label: string; short: string }[] = [
  { value: "Sea", label: "Ocean Freight (Sea)", short: "By Sea" },
  { value: "Air", label: "Air Freight", short: "By Air" },
  { value: "Road", label: "Road Freight (Truck)", short: "By Truck" },
  { value: "Rail", label: "Rail Freight", short: "By Rail" },
];
export const TERMS: { value: LoadType; label: string; short: string }[] = [
  { value: "Fcl", label: "CY / CY (FCL, Full Container Load)", short: "CY / CY" },
  { value: "Lcl", label: "CFS / CFS (LCL, Less Than Container Load)", short: "CFS / CFS (LCL)" },
];
export const CLEARED_BY: { value: ClearedBy; label: string }[] = [
  { value: "GS", label: "GS" },
  { value: "Forwarder", label: "Forwarder" },
  { value: "OtherBroker", label: "Other broker" },
];
/** Import permit statuses: the Permit stage is done once Approved. */
export const PERMIT_STATUSES: { value: PermitStatus; label: string }[] = [
  { value: "Submitted", label: "Submitted" },
  { value: "Verifying", label: "Verifying" },
  { value: "Reviewing", label: "Reviewing" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
];
export const INCOTERMS: [string, string][] = [
  ["EXW", "Ex Works"], ["FCA", "Free Carrier"], ["CPT", "Carriage Paid To"], ["CIP", "Carriage and Insurance Paid To"],
  ["DAP", "Delivered at Place"], ["DPU", "Delivered at Place Unloaded"], ["DDP", "Delivered Duty Paid"],
  ["FAS", "Free Alongside Ship"], ["FOB", "Free on Board"], ["CFR", "Cost and Freight"], ["CIF", "Cost, Insurance and Freight"],
];
export const QUANTITY_UNITS = ["ROLLS", "PKGS", "CTNS", "PCS", "SETS", "PALLETS", "BALES"];
export const MATERIALS = [
  "Garments & Apparel", "Footwear", "Textiles & Fabrics", "Vehicles & Automotive", "Machinery & Equipment",
  "Electronics & Electrical Goods", "Food & Beverages", "Agricultural Products", "Chemicals", "Pharmaceuticals & Medical Supplies",
];
export const CO_FORMS = ["A", "ANNEX", "AHK", "AANZ", "AB", "AI", "AJ", "AK", "CAM-UAE", "CCFTA", "CHILE", "CK", "D", "DFTPI-LDC", "E",
  "KLDC", "OCL", "N", "RCEP", "S", "SPT", "CRF"];
export const CO_STATUSES = ["Pending", "Draft", "Submitted", "Approved"];
/** The customs broker: us. New shipments start with it. */
export const DEFAULT_BROKER = "GRATEFUL SOLUTIONS (CAMBODIA) CO., LTD";

export const STATUS_LABEL: Record<ShipmentStatus, string> = {
  Pending: "Pending",
  InProgress: "In Progress",
  Completed: "Completed",
  Exception: "Exception",
  Cancelled: "Cancelled",
};
/** status-tag tone for each status. */
export const STATUS_TONE: Record<ShipmentStatus | ClearanceStatus, string> = {
  Pending: "pending",
  InProgress: "progress",
  Completed: "completed",
  Cleared: "completed",
  Exception: "exception",
  Cancelled: "neutral",
};
export const CLEARANCE_LABEL: Record<ClearanceStatus, string> = { Pending: "Not cleared", Cleared: "Cleared", Exception: "Exception" };

export const freightShort = (f: FreightMethod) => FREIGHT.find((x) => x.value === f)?.short ?? f;
export const termsShort = (l: LoadType) => TERMS.find((x) => x.value === l)?.short ?? "";

export const DOCUMENT_TYPES: { value: DocumentType; label: string; for?: ShipmentDirection }[] = [
  { value: "CommercialInvoice", label: "Commercial invoice" },
  { value: "PackingList", label: "Packing list" },
  { value: "BillOfLading", label: "Bill of lading" },
  { value: "CertificateOfOrigin", label: "Certificate of origin" },
  { value: "CustomsInvoicePackingList", label: "Customs INV/PL (Khmer)", for: "Import" },
  { value: "AuthorizationLetter", label: "Signed authorization letter" },
  { value: "ImportPermit", label: "Import permit", for: "Import" },
  { value: "ArrivalNotice", label: "Arrival notice", for: "Import" },
  { value: "DeliveryOrder", label: "Delivery order", for: "Import" },
  { value: "CustomsDeclaration", label: "Customs declaration" },
  { value: "BookingConfirmation", label: "Booking confirmation", for: "Export" },
  { value: "WarehouseChecklist", label: "Warehouse checklist", for: "Export" },
  { value: "VendorInvoice", label: "Vendor invoice" },
  { value: "Other", label: "Other" },
];

export const docLabel = (t: DocumentType) => DOCUMENT_TYPES.find((d) => d.value === t)?.label ?? t;

/**
 * Best guess of a document's type from its file name (CNQ26046-INV.xls → commercial invoice).
 * Returns null when there's no clue, so the operator has to pick.
 */
export function guessDocumentType(fileName: string): DocumentType | null {
  const n = fileName.toLowerCase().replace(/[_\-.]+/g, " ");
  const has = (...words: string[]) => words.some((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(n));
  if (has("permit")) return "ImportPermit";
  if (has("arrival", "an")) return "ArrivalNotice";
  if (has("do", "delivery order", "release")) return "DeliveryOrder";
  if (has("hbl", "mbl", "bl", "b l", "bill of lading", "obl", "seaway")) return "BillOfLading";
  if (has("co", "form e", "form d", "form a", "certificate of origin", "origin")) return "CertificateOfOrigin";
  if (has("khmer", "kh", "customs inv")) return "CustomsInvoicePackingList";
  if (has("auth", "authorization", "authorisation")) return "AuthorizationLetter";
  if (has("booking", "so", "shipping order")) return "BookingConfirmation";
  if (has("checklist", "warehouse")) return "WarehouseChecklist";
  if (has("declaration", "sad", "cusdec")) return "CustomsDeclaration";
  if (has("pl", "packing")) return "PackingList";
  if (has("inv", "invoice", "ci")) return "CommercialInvoice";
  return null;
}

export const PAPER_TYPES: { value: ClientPaperType; label: string }[] = [
  { value: "AuthorizationLetter", label: "Authorization letter" },
  { value: "CdcMasterList", label: "CDC / QIP master list" },
  { value: "PatentTax", label: "Patent tax certificate" },
  { value: "VatCertificate", label: "VAT registration certificate" },
  { value: "BusinessRegistration", label: "Business registration (MOC)" },
  { value: "BrokerCard", label: "Customs broker card" },
  { value: "Other", label: "Other" },
];

/** Days from today (local) to a YYYY-MM-DD date; negative once past. */
export function daysUntil(date: string): number {
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - t) / 86_400_000);
}

/** "Thu 12 Nov" for YYYY-MM-DD. */
export function fmtDay(date?: string | null, withYear = false): string {
  if (!date) return "—";
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** "5 Nov · 10:15" for an ISO timestamp. */
export function fmtStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/** "3h ago", "yesterday", "5 Nov". */
export function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return "yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Due-date label and status-tag tone for a job. */
export function dueTag(due?: string | null): { label: string; tone: string } | null {
  if (!due) return null;
  const left = daysUntil(due);
  if (left < 0) return { label: `Overdue ${-left}d`, tone: "exception" };
  if (left === 0) return { label: "Due today", tone: "pending" };
  if (left === 1) return { label: "Due tomorrow", tone: "pending" };
  return { label: `Due ${fmtDay(due)}`, tone: "neutral" };
}

/** Empty strings to null so the API stores nothing. */
export const blankToNull = (v: string | null | undefined) => (v == null || v.trim() === "" ? null : v.trim());
export const numOrNull = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));
