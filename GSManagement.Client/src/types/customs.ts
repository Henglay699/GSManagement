// Matches GSManagement.Api/Features/CustomsFeature/DTOs/CustomsDTOs.cs.
import type { ShipmentDirection } from "./shipment";

export type ChargeCategory = "Service" | "Reimbursement" | "DebitNote" | "BrokerFee" | "Thc" | "OtherCost";
export type BillingDocType = "TaxInvoice" | "Disbursement" | "DebitNote";
export type BillingDocStatus = "Issued" | "Void";
export type StatementKind = "Invoice" | "DebitNote";
export type PaymentMethod = "Cash" | "BankTransfer" | "Cheque";
export type CdcCategory = "Machinery" | "RawMaterial" | "Accessory" | "ConstructionMaterial" | "ChemicalMaterial" | "Other";
export type CdcCondition = "OK" | "CHECK" | "OVER";

/* ------------------------------- Settings ------------------------------- */

export interface CompanyProfile {
  nameEn: string;
  nameKm?: string | null;
  addressEn?: string | null;
  addressKm?: string | null;
  vatTin?: string | null;
  phone?: string | null;
  email?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNo?: string | null;
  vatPercent: number;
  defaultCommissionUsd: number;
  defaultKhrPerUsd: number;
}

export interface ExchangeRate {
  id: number;
  effectiveDate: string;
  khrPerUsd: number;
}

export interface CustomsPort {
  id: number;
  code: string;
  number?: string | null;
  name: string;
  isActive: boolean;
  declarationCount: number;
}

export interface CustomsSettings {
  company: CompanyProfile;
  rates: ExchangeRate[];
  ports: CustomsPort[];
  currentRate: number;
  /** Today's National Bank of Cambodia rate; null when its site can't be reached. */
  officialRate?: number | null;
}

export interface CustomsLookups {
  ports: CustomsPort[];
  currentRate: number;
  vatPercent: number;
}

/* ------------------------------- Cargo & declarations ------------------------------- */

export interface CargoLine {
  id: number;
  lineNo: number;
  description: string;
  poNo?: string | null;
  styleNo?: string | null;
  hsCode?: string | null;
  material?: string | null;
  quantity: number;
  unit?: string | null;
  ctns: number;
  cbm: number;
  netWeightKg: number;
  grossWeightKg: number;
  unitPrice: number;
  amount: number;
  cdcItemId?: number | null;
  cdcRef?: string | null;
  cdcName?: string | null;
  cdcBalanceAfter?: number | null;
  overrideReason?: string | null;
  overrideBy?: string | null;
  hsDescription?: string | null;
  packageType?: string | null;
  customsProcedure?: string | null;
  remarks?: string | null;
}

export interface CargoInvoice {
  id: number;
  invoiceNo: string;
  invoiceDate?: string | null;
  description?: string | null;
  currency: string;
  packages?: number | null;
  grossWeightKg?: number | null;
  netWeightKg?: number | null;
  cbm?: number | null;
  amount: number;
  lines: CargoLine[];
  /** Import: the CDC master list the invoice draws on, and its number. */
  cdcMasterListId?: number | null;
  cdcNo?: string | null;
}

export interface ShipmentContainerRow {
  id: number;
  containerNo: string;
  size?: string | null;
  linerSeal?: string | null;
  customsSeal?: string | null;
  truckNo?: string | null;
}

export interface Charge {
  id: number;
  category: ChargeCategory;
  description: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  amount: number;
  mark?: string | null;
  locked: boolean;
}

export interface DocRef {
  id: number;
  type: BillingDocType;
  docNo: string;
  docDate: string;
  status: BillingDocStatus;
  total: number;
}

export interface DeclarationTotals {
  service: number;
  vat: number;
  reimbursement: number;
  debitNote: number;
  clearFee: number;
  thc: number;
  otherCost: number;
  commission: number;
  netProfit: number;
}

export interface Declaration {
  id: number;
  declarationNo: string;
  declarationDate: string;
  portId?: number | null;
  portCode?: string | null;
  portName?: string | null;
  billingDate: string;
  exchangeRate: number;
  commission: number;
  brokerPaidOn?: string | null;
  notes?: string | null;
  charges: Charge[];
  totals: DeclarationTotals;
  documents: DocRef[];
  toIssue: BillingDocType[];
  canEdit: boolean;
  canDelete: boolean;
}

export interface ShipmentCustoms {
  shipmentId: number;
  jobNo: string;
  direction: ShipmentDirection;
  clientId: number;
  clientHasCdc: boolean;
  invoices: CargoInvoice[];
  containers: ShipmentContainerRow[];
  declarations: Declaration[];
  canEditCargo: boolean;
  canEditCharges: boolean;
  canManageAccounting: boolean;
  canOverrideCdc: boolean;
}

export interface SaveCargoLine {
  description: string;
  poNo?: string | null;
  styleNo?: string | null;
  hsCode?: string | null;
  material?: string | null;
  quantity: number;
  unit?: string | null;
  ctns: number;
  cbm: number;
  netWeightKg: number;
  grossWeightKg: number;
  unitPrice: number;
  cdcItemId?: number | null;
  overrideReason?: string | null;
  hsDescription?: string | null;
  packageType?: string | null;
  customsProcedure?: string | null;
  remarks?: string | null;
}

export interface SaveCargoInvoice {
  invoiceNo: string;
  invoiceDate?: string | null;
  description?: string | null;
  currency?: string | null;
  packages?: number | null;
  grossWeightKg?: number | null;
  lines: SaveCargoLine[];
  /** Import: required when a line takes a CDC item; every item must be on this list. */
  cdcMasterListId?: number | null;
}

export interface SaveDeclaration {
  declarationNo: string;
  declarationDate: string;
  portId?: number | null;
  notes?: string | null;
  billingDate?: string | null;
  exchangeRate?: number | null;
  commission?: number | null;
}

export interface SaveCharge {
  category: ChargeCategory;
  description: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  mark?: string | null;
}

export interface IssueResult {
  issued: number;
  docNos: string[];
  skipped: string[];
}

/* ------------------------------- CDC ------------------------------- */

export interface CdcItem {
  id: number;
  lineNo: number;
  declareRef: string;
  category: CdcCategory;
  name: string;
  newOrUsed?: string | null;
  unit: string;
  approvedQty: number;
  unitPrice: number;
  remarks?: string | null;
  openingImportedQty: number;
  importedQty: number;
  balance: number;
  balancePercent: number;
  condition: CdcCondition;
  isActive: boolean;
  usageCount: number;
  hsCode?: string | null;
  originCountry?: string | null;
  serialNo?: string | null;
  model?: string | null;
  netWeightKg?: number | null;
  marks?: string | null;
}

export interface CdcMasterList {
  id: number;
  cdcNo: string;
  approvedDate?: string | null;
  validUntil?: string | null;
  isOpen: boolean;
  notes?: string | null;
  itemCount: number;
  checkCount: number;
  overCount: number;
  /** Some item is on an invoice: the list can be closed but not deleted. */
  used: boolean;
}

export interface SaveCdcMasterList {
  cdcNo: string;
  approvedDate?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  isOpen: boolean;
}

export interface CdcList {
  clientId: number;
  clientName: string;
  canEdit: boolean;
  lists: CdcMasterList[];
  /** The list whose items are shown; null when the client has none. */
  listId?: number | null;
  items: CdcItem[];
  checkCount: number;
  overCount: number;
}

export interface CdcUsage {
  shipmentId: number;
  jobNo: string;
  invoiceNo: string;
  invoiceDate?: string | null;
  quantity: number;
  overrideReason?: string | null;
  cancelled: boolean;
}

export interface CdcItemDetail {
  item: CdcItem;
  cdcNo: string;
  usage: CdcUsage[];
}

export interface SaveCdcItem {
  lineNo: number;
  /** The CDC item no. (I-1, II-3…); blank gives the next number of the category. */
  declareRef?: string | null;
  category: CdcCategory;
  name: string;
  newOrUsed?: string | null;
  unit: string;
  approvedQty: number;
  unitPrice: number;
  remarks?: string | null;
  openingImportedQty: number;
  isActive: boolean;
  hsCode?: string | null;
  originCountry?: string | null;
  serialNo?: string | null;
  model?: string | null;
  netWeightKg?: number | null;
  marks?: string | null;
}

export interface CdcOption {
  id: number;
  masterListId: number;
  cdcNo: string;
  declareRef: string;
  name: string;
  unit: string;
  category: CdcCategory;
  balance: number;
  /** Unit price on the master list: a hint for the invoice line, which may differ. */
  unitPrice: number;
  hsCode?: string | null;
}

export interface CdcImportResult {
  dryRun: boolean;
  added: number;
  updated: number;
  unchanged: number;
  rows: { sheetRow: number; declareRef: string; name: string; category: CdcCategory; unit: string; approvedQty: number; openingImportedQty: number; action: "Add" | "Update" | "Unchanged" }[];
  problems: string[];
}

/* ------------------------------- Accounting ------------------------------- */

export interface LedgerRow {
  declarationId: number;
  shipmentId: number;
  jobNo: string;
  direction: ShipmentDirection;
  declarationNo: string;
  declarationDate: string;
  billingDate: string;
  clientId: number;
  clientName: string;
  clientCode?: string | null;
  portCode?: string | null;
  portNumber?: string | null;
  portName?: string | null;
  hblNo?: string | null;
  containers?: string | null;
  invNo?: string | null;
  disNo?: string | null;
  dnNo?: string | null;
  exchangeRate: number;
  clearFee: number;
  thc: number;
  otherPay: number;
  commission: number;
  invRevenue: number;
  vat: number;
  disTotal: number;
  dnTotal: number;
  netProfit: number;
  invoiced: boolean;
  brokerPaidOn?: string | null;
}

export interface LedgerTotals {
  declarations: number;
  clearFee: number;
  thc: number;
  otherPay: number;
  commission: number;
  invRevenue: number;
  vat: number;
  disTotal: number;
  dnTotal: number;
  netProfit: number;
  notInvoiced: number;
  brokerOutstanding: number;
}

export interface Ledger {
  month: string;
  rows: LedgerRow[];
  totals: LedgerTotals;
}

export interface BrokerMonth {
  month: string;
  rows: LedgerRow[];
  owed: number;
  paid: number;
  outstanding: number;
}

export interface Statement {
  kind: StatementKind;
  label: string;
  total: number;
  paid: number;
  balance: number;
}

export type BillingStage = "Not invoiced" | "To issue" | "Awaiting payment" | "Partly paid" | "Paid";

export interface ClientBillingSummary {
  clientId: number;
  clientName: string;
  clientCode?: string | null;
  declarations: number;
  toIssue: number;
  invoiceStatement: number;
  debitNoteStatement: number;
  paid: number;
  balance: number;
  stage: BillingStage;
}

export interface BillingMonth {
  month: string;
  clients: ClientBillingSummary[];
  billed: number;
  paid: number;
  balance: number;
}

export interface BillingDeclaration {
  declarationId: number;
  shipmentId: number;
  jobNo: string;
  declarationNo: string;
  billingDate: string;
  service: number;
  reimbursement: number;
  debitNote: number;
  documents: DocRef[];
  toIssue: BillingDocType[];
}

export interface Receipt {
  id: number;
  receiptNo: string;
  clientId: number;
  clientName: string;
  periodMonth: string;
  kind: StatementKind;
  receiptDate: string;
  amount: number;
  amountInWords: string;
  method: PaymentMethod;
  paymentRef?: string | null;
  note?: string | null;
  status: BillingDocStatus;
  voidReason?: string | null;
}

export interface DocumentListItem {
  id: number;
  type: BillingDocType;
  docNo: string;
  docDate: string;
  status: BillingDocStatus;
  clientId: number;
  clientName: string;
  shipmentId?: number | null;
  jobNo?: string | null;
  declarationNo?: string | null;
  reference?: string | null;
  subtotal: number;
  vat: number;
  total: number;
}

export interface ClientBilling {
  month: string;
  clientId: number;
  clientName: string;
  clientCode?: string | null;
  declarations: BillingDeclaration[];
  documents: DocumentListItem[];
  statements: Statement[];
  receipts: Receipt[];
  canManage: boolean;
}

export interface DocumentLine {
  lineNo: number;
  description: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  amount: number;
  vatable: boolean;
  mark?: string | null;
}

export interface ShipmentPrintFacts {
  shipper?: string | null;
  consignee?: string | null;
  hblNo?: string | null;
  bookingNo?: string | null;
  vessel?: string | null;
  containers?: string | null;
  origin?: string | null;
  destination?: string | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  grossWeightKg?: number | null;
  cbm?: number | null;
  etd?: string | null;
  eta?: string | null;
}

export interface BillingDocument {
  id: number;
  type: BillingDocType;
  docNo: string;
  docDate: string;
  status: BillingDocStatus;
  clientId: number;
  clientCode?: string | null;
  shipmentId?: number | null;
  jobNo?: string | null;
  declarationId?: number | null;
  declarationNo?: string | null;
  billToName: string;
  billToNameKm?: string | null;
  billToAddress?: string | null;
  billToVatTin?: string | null;
  reference?: string | null;
  notes?: string | null;
  exchangeRate: number;
  vatPercent: number;
  subtotal: number;
  vat: number;
  total: number;
  voidReason?: string | null;
  voidedAt?: string | null;
  createdBy?: string | null;
  createdAt: string;
  lines: DocumentLine[];
  shipment?: ShipmentPrintFacts | null;
}

export interface MonthPack {
  month: string;
  company: CompanyProfile;
  billing: ClientBilling;
  documents: BillingDocument[];
}

export interface DocumentQuery {
  type?: BillingDocType;
  month?: string;
  clientId?: number;
  status?: BillingDocStatus;
  search?: string;
  pageNumber?: number;
  pageSize?: number;
}
