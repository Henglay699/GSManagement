import { DEFAULT_BROKER } from "./shipment";
import type { ClearedBy, FreightMethod, LoadType, PermitStatus, SaveShipmentDto, ShipmentDetail, ShipmentDirection, StageInfo } from "../types/shipment";

// The shipment form's state (every input as text) and its conversions, kept apart from the
// components. The stage rules mirror the API's Stages.cs so the Overview follows the form live.

export interface LineForm {
  key: string;
  description: string;
  poNo: string;
  styleNo: string;
  hsCode: string;
  material: string;
  quantity: string;
  unit: string;
  ctns: string;
  cbm: string;
  netWeightKg: string;
  grossWeightKg: string;
  unitPrice: string;
  cdcItemId: string;
  overrideReason: string;
  hsDescription: string;
  packageType: string;
  customsProcedure: string;
  remarks: string;
}

export interface InvoiceForm {
  key: string;
  invoiceNo: string;
  invoiceDate: string;
  description: string;
  currency: string;
  /** Import: the CDC master list the invoice's items come from ("" = none chosen yet). */
  cdcMasterListId: string;
  /** Its number as saved, to show a list that has since been closed. */
  cdcNo: string;
  lines: LineForm[];
}

export interface ContainerForm {
  key: string;
  containerNo: string;
  size: string;
  linerSeal: string;
  customsSeal: string;
  truckNo: string;
}

export interface DeclarationForm {
  key: string;
  id: number | null;
  declarationNo: string;
  declarationDate: string;
  notes: string;
}

export interface PlanForm {
  direction: ShipmentDirection;
  freight: FreightMethod;
  loadType: LoadType;
  clientId: string;
  ownerId: string;
  clearedBy: ClearedBy;
  incoterm: string;
  receivedDocumentDate: string;
  isException: boolean;
  shipperName: string;
  consigneeName: string;
  forwarderName: string;
  brokerName: string;
  originCountry: string;
  destinationCountry: string;
  material: string;
  quantity: string;
  quantityUnit: string;
  cbm: string;
  clearancePortId: string;
  etdPort: string;
  bookingNo: string;
  hblNo: string;
  hblDate: string;
  vessel: string;
  voyageNo: string;
  flightNo: string;
  crd: string;
  etd: string;
  atd: string;
  eta: string;
  ata: string;
  arriveFty: string;
  checkInDate: string;
  doDate: string;
  permitStatus: string;
  authorizeDate: string;
  cutOffDate: string;
  airCutoffAt: string;
  cyCutoffAt: string;
  siCutoffAt: string;
  vgmCutoffAt: string;
  stuffingDate: string;
  thcHblNo: string;
  thcHblDate: string;
  thcHblAmount: string;
  coForm: string;
  coNumber: string;
  coStatus: string;
  notes: string;
  invoices: InvoiceForm[];
  containers: ContainerForm[];
  declarations: DeclarationForm[];
}

let seq = 0;
export const key = () => `f${++seq}`;

export const blankLine = (): LineForm => ({
  key: key(), description: "", poNo: "", styleNo: "", hsCode: "", material: "", quantity: "", unit: "", ctns: "", cbm: "",
  netWeightKg: "", grossWeightKg: "", unitPrice: "", cdcItemId: "", overrideReason: "",
  hsDescription: "", packageType: "", customsProcedure: "", remarks: "",
});
export const blankInvoice = (invoiceDate = ""): InvoiceForm => ({
  key: key(), invoiceNo: "", invoiceDate, description: "", currency: "USD", cdcMasterListId: "", cdcNo: "", lines: [blankLine()],
});
export const blankContainer = (): ContainerForm => ({ key: key(), containerNo: "", size: "40HQ", linerSeal: "", customsSeal: "", truckNo: "" });
export const blankDeclaration = (): DeclarationForm => ({ key: key(), id: null, declarationNo: "", declarationDate: "", notes: "" });

export function emptyForm(direction: ShipmentDirection, clientId = ""): PlanForm {
  return {
    direction, freight: "Sea", loadType: "Fcl", clientId, ownerId: "", clearedBy: "GS", incoterm: "", receivedDocumentDate: "",
    isException: false, shipperName: "", consigneeName: "", forwarderName: "", brokerName: DEFAULT_BROKER,
    originCountry: "", destinationCountry: "", material: direction === "Export" ? "Garments & Apparel" : "", quantity: "",
    quantityUnit: direction === "Export" ? "CTNS" : "", cbm: "", clearancePortId: "", etdPort: "", bookingNo: "", hblNo: "",
    hblDate: "", vessel: "", voyageNo: "", flightNo: "", crd: "", etd: "", atd: "", eta: "", ata: "", arriveFty: "", checkInDate: "",
    doDate: "", permitStatus: "", authorizeDate: "", cutOffDate: "", airCutoffAt: "", cyCutoffAt: "", siCutoffAt: "", vgmCutoffAt: "",
    stuffingDate: "", thcHblNo: "", thcHblDate: "", thcHblAmount: "", coForm: "", coNumber: "", coStatus: "", notes: "",
    invoices: [blankInvoice()], containers: [blankContainer()], declarations: [blankDeclaration()],
  };
}

const s = (v?: string | number | null) => (v == null ? "" : String(v));

/** "2026-11-21T03:00:00Z" → "2026-11-21T10:00" in Phnom Penh time, for datetime-local inputs. */
const localDateTime = (iso?: string | null) =>
  iso
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Phnom_Penh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      })
        .format(new Date(iso))
        .replace(" ", "T")
    : "";

export function fromDetail(d: ShipmentDetail): PlanForm {
  return {
    direction: d.direction, freight: d.freight, loadType: d.loadType, clientId: String(d.clientId), ownerId: d.owner ? String(d.owner.id) : "",
    clearedBy: d.clearedBy, incoterm: s(d.incoterm), receivedDocumentDate: s(d.receivedDocumentDate), isException: d.isException,
    shipperName: s(d.shipperName), consigneeName: s(d.consigneeName), forwarderName: s(d.forwarderName), brokerName: s(d.brokerName),
    originCountry: s(d.originCountry), destinationCountry: s(d.destinationCountry), material: s(d.material), quantity: s(d.quantity),
    quantityUnit: s(d.quantityUnit), cbm: s(d.cbm), clearancePortId: s(d.clearancePortId), etdPort: s(d.etdPort), bookingNo: s(d.bookingNo),
    hblNo: s(d.hblNo), hblDate: s(d.hblDate), vessel: s(d.vessel), voyageNo: s(d.voyageNo), flightNo: s(d.flightNo), crd: s(d.crd),
    etd: s(d.etd), atd: s(d.atd), eta: s(d.eta), ata: s(d.ata), arriveFty: s(d.arriveFty), checkInDate: s(d.checkInDate), doDate: s(d.doDate),
    permitStatus: s(d.permitStatus), authorizeDate: s(d.authorizeDate), cutOffDate: s(d.cutOffDate), airCutoffAt: localDateTime(d.airCutoffAt),
    cyCutoffAt: localDateTime(d.cyCutoffAt), siCutoffAt: localDateTime(d.siCutoffAt), vgmCutoffAt: localDateTime(d.vgmCutoffAt),
    stuffingDate: s(d.stuffingDate), thcHblNo: s(d.thcHblNo), thcHblDate: s(d.thcHblDate), thcHblAmount: s(d.thcHblAmount),
    coForm: s(d.coForm), coNumber: s(d.coNumber), coStatus: s(d.coStatus), notes: s(d.notes),
    invoices: d.invoices.length
      ? d.invoices.map((i) => ({
          key: key(), invoiceNo: i.invoiceNo, invoiceDate: s(i.invoiceDate), description: s(i.description), currency: i.currency,
          cdcMasterListId: s(i.cdcMasterListId), cdcNo: s(i.cdcNo),
          lines: i.lines.map((l) => ({
            key: key(), description: l.description, poNo: s(l.poNo), styleNo: s(l.styleNo), hsCode: s(l.hsCode), material: s(l.material),
            quantity: s(l.quantity || ""), unit: s(l.unit), ctns: s(l.ctns || ""), cbm: s(l.cbm || ""), netWeightKg: s(l.netWeightKg || ""),
            grossWeightKg: s(l.grossWeightKg || ""), unitPrice: s(l.unitPrice || ""), cdcItemId: s(l.cdcItemId), overrideReason: s(l.overrideReason),
            hsDescription: s(l.hsDescription), packageType: s(l.packageType), customsProcedure: s(l.customsProcedure), remarks: s(l.remarks),
          })),
        }))
      : [blankInvoice()],
    containers: d.containers.length
      ? d.containers.map((c) => ({ key: key(), containerNo: c.containerNo, size: s(c.size), linerSeal: s(c.linerSeal), customsSeal: s(c.customsSeal), truckNo: s(c.truckNo) }))
      : d.loadType === "Fcl" && d.freight !== "Air" ? [blankContainer()] : [],
    declarations: d.declarations.length
      ? d.declarations.map((x) => ({ key: key(), id: x.id, declarationNo: x.declarationNo, declarationDate: x.declarationDate, notes: s(x.notes) }))
      : [blankDeclaration()],
  };
}

export const toNum = (v: string) => {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const str = (v: string) => (v.trim() === "" ? null : v.trim());
const numOrNull = (v: string) => (v.trim() === "" ? null : toNum(v));
const lineFilled = (l: LineForm) => [l.description, l.poNo, l.styleNo, l.hsCode, l.quantity, l.ctns, l.unitPrice, l.cdcItemId].some((x) => x.trim() !== "");

/** The request body: blank rows dropped, air / import-only fields cleared. */
export function toDto(f: PlanForm): SaveShipmentDto {
  const air = f.freight === "Air";
  const imp = f.direction === "Import";
  return {
    direction: f.direction, freight: f.freight, loadType: air ? "None" : f.loadType, clientId: Number(f.clientId),
    ownerId: f.ownerId ? Number(f.ownerId) : null, clearedBy: f.clearedBy, incoterm: str(f.incoterm), receivedDocumentDate: str(f.receivedDocumentDate),
    isException: f.isException, shipperName: str(f.shipperName), consigneeName: str(f.consigneeName), forwarderName: str(f.forwarderName),
    brokerName: str(f.brokerName), originCountry: imp ? str(f.originCountry) : null, destinationCountry: imp ? null : str(f.destinationCountry),
    material: str(f.material), quantity: numOrNull(f.quantity), quantityUnit: str(f.quantityUnit), cbm: numOrNull(f.cbm),
    clearancePortId: f.clearancePortId ? Number(f.clearancePortId) : null, etdPort: imp ? null : str(f.etdPort), bookingNo: str(f.bookingNo),
    hblNo: str(f.hblNo), hblDate: str(f.hblDate), vessel: air ? null : str(f.vessel), voyageNo: air ? null : str(f.voyageNo),
    flightNo: air ? str(f.flightNo) : null, crd: str(f.crd), etd: str(f.etd), atd: str(f.atd), eta: str(f.eta), ata: str(f.ata),
    arriveFty: imp ? str(f.arriveFty) : null, checkInDate: air ? str(f.checkInDate) : null, doDate: imp ? str(f.doDate) : null,
    permitStatus: imp ? (str(f.permitStatus) as PermitStatus | null) : null, authorizeDate: imp ? str(f.authorizeDate) : null, cutOffDate: str(f.cutOffDate),
    airCutoffAt: !imp && air ? str(f.airCutoffAt) : null, cyCutoffAt: !imp && !air ? str(f.cyCutoffAt) : null,
    siCutoffAt: !imp && !air ? str(f.siCutoffAt) : null, vgmCutoffAt: !imp && !air ? str(f.vgmCutoffAt) : null,
    stuffingDate: !imp && !air ? str(f.stuffingDate) : null, thcHblNo: str(f.thcHblNo), thcHblDate: str(f.thcHblDate),
    thcHblAmount: numOrNull(f.thcHblAmount), coForm: imp ? null : str(f.coForm), coNumber: imp ? null : str(f.coNumber),
    coStatus: imp ? null : str(f.coStatus), notes: str(f.notes),
    invoices: f.invoices
      .filter((i) => i.invoiceNo.trim() || i.lines.some(lineFilled))
      .map((i) => ({
        invoiceNo: i.invoiceNo.trim(), invoiceDate: str(i.invoiceDate), description: str(i.description), currency: str(i.currency) ?? "USD",
        packages: null, grossWeightKg: null,
        cdcMasterListId: imp && i.cdcMasterListId ? Number(i.cdcMasterListId) : null,
        lines: i.lines.filter(lineFilled).map((l) => ({
          description: l.description.trim(), poNo: str(l.poNo), styleNo: str(l.styleNo), hsCode: str(l.hsCode), material: str(l.material),
          quantity: toNum(l.quantity), unit: str(l.unit), ctns: toNum(l.ctns), cbm: toNum(l.cbm), netWeightKg: toNum(l.netWeightKg),
          grossWeightKg: toNum(l.grossWeightKg), unitPrice: toNum(l.unitPrice), cdcItemId: l.cdcItemId ? Number(l.cdcItemId) : null,
          overrideReason: str(l.overrideReason),
          hsDescription: str(l.hsDescription), packageType: str(l.packageType), customsProcedure: str(l.customsProcedure), remarks: str(l.remarks),
        })),
      })),
    containers: air ? [] : f.containers.filter((c) => c.containerNo.trim()).map((c) => ({
      containerNo: c.containerNo.trim(), size: str(c.size), linerSeal: str(c.linerSeal), customsSeal: str(c.customsSeal),
      truckNo: f.freight === "Road" ? str(c.truckNo) : null,
    })),
    declarations: f.declarations
      .filter((d) => d.id || d.declarationNo.trim() || d.declarationDate || d.notes.trim())
      .map((d) => ({ id: d.id, declarationNo: str(d.declarationNo), declarationDate: str(d.declarationDate), notes: str(d.notes) })),
  };
}

const has = (v?: string | null) => !!v && v.trim() !== "";
const gap = (ok: boolean, field: string, label: string) => (ok ? [] : [{ field, label }]);
const stage = (key: string, label: string, missing: { field: string; label: string }[]): StageInfo => ({ key, label, complete: missing.length === 0, missing });

/** The stages of work, from the form as typed (the API's Stages.Of). */
export function stagesOf(f: PlanForm): StageInfo[] {
  const air = f.freight === "Air";
  const invoices = f.invoices.some((i) => has(i.invoiceNo));
  const cleared = f.declarations.some((d) => has(d.declarationNo) && has(d.declarationDate));
  const decl = "Customs declaration no. and date";
  if (f.direction === "Import")
    return [
      stage("HBL_RELEASE", "HBL Release", gap(has(f.hblDate), "hblDate", air ? "HAWB / MAWB date" : "HBL date")),
      stage("INVOICE_PL", "Invoice / PL", gap(invoices, "invoices", "Cargo invoice no.")),
      stage("PERMIT", "Permit", gap(f.permitStatus === "Approved", "permitStatus", "Permit approved")),
      stage("ARRIVAL_DO", "Arrival & DO", [...gap(has(f.ata), "ata", "ATA"), ...gap(has(f.doDate), "doDate", "DO date")]),
      stage("AUTHORIZE", "Authorize", gap(has(f.authorizeDate), "authorizeDate", "Authorize date")),
      stage("CLEARANCE", "Clearance", gap(cleared, "declarations", decl)),
      stage("DELIVERY", "Delivery", gap(has(f.arriveFty), "arriveFty", "Arrive FTY date")),
    ];
  const containerReady = air
    ? has(f.checkInDate)
    : f.containers.some((c) => has(c.containerNo) && (has(c.linerSeal) || has(c.customsSeal)));
  const charged = has(f.thcHblNo) || has(f.thcHblDate) || toNum(f.thcHblAmount) > 0;
  const coDone = has(f.coNumber) || f.coStatus.trim().toLowerCase() === "approved";
  return [
    stage("BOOKING", "Booking", gap(has(f.bookingNo), "bookingNo", air ? "MAWB no." : "Booking no.")),
    stage("INVOICE_PL", "Invoice / PL", gap(invoices, "invoices", "Cargo invoice no.")),
    stage("CONTAINER_SEAL", "Container & Seal", air
      ? gap(containerReady, "checkInDate", "Check-in date")
      : gap(containerReady, "containers", "Container no. with a liner or customs seal")),
    stage("CLEARANCE", "Clearance", gap(cleared, "declarations", decl)),
    stage("DEPARTURE", "Departure", gap(has(f.atd), "atd", "ATD")),
    stage("BL_RELEASE", "BL Release", gap(has(f.hblDate), "hblDate", air ? "HAWB / MAWB date" : "BL date")),
    stage("INVOICE_CHARGE", "Invoice Charge", gap(charged, "thcHblNo", "Invoice / THC no., date or amount")),
    stage("CO", "CO", gap(coDone, "coNumber", "CO number (or CO status Approved)")),
  ];
}

/** Totals of the invoice lines, for the automatic quantity / CBM and the cargo summary. */
export function lineTotals(f: PlanForm) {
  return f.invoices.reduce(
    (t, inv) => {
      inv.lines.forEach((l) => {
        t.ctns += toNum(l.ctns);
        t.pcs += toNum(l.quantity);
        t.nw += toNum(l.netWeightKg);
        t.gw += toNum(l.grossWeightKg);
        t.cbm += toNum(l.cbm);
        t.fob += Math.round(toNum(l.quantity) * toNum(l.unitPrice) * 100) / 100;
      });
      return t;
    },
    { ctns: 0, pcs: 0, nw: 0, gw: 0, cbm: 0, fob: 0 },
  );
}

const FIELD_TAB: Record<string, number> = {
  clientId: 0, shipperName: 0, consigneeName: 0, forwarderName: 0, brokerName: 0, originCountry: 0, destinationCountry: 0, material: 0,
  quantity: 0, quantityUnit: 0, cbm: 0, receivedDocumentDate: 0, incoterm: 0,
  invoices: 1,
  bookingNo: 2, hblNo: 2, hblDate: 2, doDate: 2, permitStatus: 2, authorizeDate: 2, eta: 2, ata: 2, arriveFty: 2, etd: 2, atd: 2, crd: 2,
  vessel: 2, voyageNo: 2, containers: 2, checkInDate: 2, flightNo: 2, coForm: 2, coNumber: 2, coStatus: 2, cutOffDate: 2,
  clearancePortId: 3, declarations: 3, thcHblNo: 3, thcHblDate: 3, thcHblAmount: 3, notes: 3,
};
const IMPORT_TOTALS = ["quantity", "quantityUnit", "cbm"];
/** Which tab holds a field, so "Enter now" opens the right one. An import's totals are with its items. */
export const fieldTab = (field: string, imp: boolean) => (imp && IMPORT_TOTALS.includes(field) ? 1 : (FIELD_TAB[field] ?? 0));

/** What an import invoice line must have before it can be saved, and how the form names it.
 *  (Its unit isn't here: it comes with the CDC item.) */
export const IMPORT_LINE_REQUIRED: [keyof LineForm, string][] = [
  ["cdcItemId", "CDC item"], ["description", "description"], ["quantity", "quantity"],
  ["netWeightKg", "net weight"], ["grossWeightKg", "gross weight"], ["unitPrice", "unit price"], ["ctns", "number of packages"],
];
const NUMBER_FIELDS = new Set<keyof LineForm>(["quantity", "netWeightKg", "grossWeightKg", "unitPrice", "ctns"]);
/** The required fields an import line is missing (numbers must be above zero). */
export const importLineMissing = (l: LineForm): (keyof LineForm)[] =>
  IMPORT_LINE_REQUIRED.map(([k]) => k).filter((k) => (NUMBER_FIELDS.has(k) ? !(toNum(l[k] as string) > 0) : !(l[k] as string).trim()));
