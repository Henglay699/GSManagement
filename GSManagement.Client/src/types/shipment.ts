// Matches GSManagement.Api/Features/ShipmentFeature/DTOs/ShipmentDTOs.cs.
import type { CargoInvoice, SaveCargoInvoice, ShipmentContainerRow } from "./customs";

export type ShipmentDirection = "Import" | "Export";
export type FreightMethod = "Sea" | "Air" | "Road" | "Rail";
export type LoadType = "Fcl" | "Lcl" | "None";
export type ClearedBy = "GS" | "Forwarder" | "OtherBroker";
export type PermitStatus = "Submitted" | "Verifying" | "Reviewing" | "Approved" | "Rejected";
export type ShipmentStatus = "Pending" | "InProgress" | "Completed" | "Exception" | "Cancelled";
export type ClearanceStatus = "Pending" | "Cleared" | "Exception";

export type DocumentType =
  | "CommercialInvoice"
  | "PackingList"
  | "BillOfLading"
  | "CertificateOfOrigin"
  | "CustomsInvoicePackingList"
  | "AuthorizationLetter"
  | "ImportPermit"
  | "ArrivalNotice"
  | "DeliveryOrder"
  | "CustomsDeclaration"
  | "BookingConfirmation"
  | "WarehouseChecklist"
  | "VendorInvoice"
  | "Other";

export type ShipmentEventType =
  | "Created"
  | "Edited"
  | "Completed"
  | "Approved"
  | "Overridden"
  | "SentBack"
  | "Reassigned"
  | "DocumentAdded"
  | "DocumentRemoved"
  | "DocumentsRequested"
  | "Cancelled";

export interface Person {
  id: number;
  userName: string;
  imageUrl?: string | null;
}

export interface StageGap {
  field: string;
  label: string;
}

export interface StageInfo {
  key: string;
  label: string;
  complete: boolean;
  missing: StageGap[];
}

export interface PlanContainer {
  containerNo: string;
  size?: string | null;
  linerSeal?: string | null;
  customsSeal?: string | null;
}

/** A row of the Shipping Plans (and My Work). */
export interface PlanRow {
  id: number;
  jobNo: string;
  direction: ShipmentDirection;
  freight: FreightMethod;
  loadType: LoadType;
  clientId: number;
  clientName: string;
  clientCode?: string | null;
  status: ShipmentStatus;
  clearanceStatus: ClearanceStatus;
  stage: string;
  stageLabel: string;
  stagesDone: number;
  stageCount: number;
  missing: string[];
  billing: "Not yet" | "To issue" | "Invoiced" | "No charges";
  invoiceNos: string[];
  invoiceDate?: string | null;
  hblNo?: string | null;
  containers: PlanContainer[];
  eta?: string | null;
  ata?: string | null;
  etd?: string | null;
  atd?: string | null;
  arriveFty?: string | null;
  declarationNos: string[];
  declarationDate?: string | null;
  forwarderName?: string | null;
  portCode?: string | null;
  portName?: string | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  shipperName?: string | null;
  consigneeName?: string | null;
  country?: string | null;
  bookingNo?: string | null;
  crd?: string | null;
  thcHblNo?: string | null;
  thcHblDate?: string | null;
  thcHblAmount?: number | null;
  vessel?: string | null;
  voyageNo?: string | null;
  coForm?: string | null;
  coNumber?: string | null;
  coStatus?: string | null;
  netWeightKg: number;
  grossWeightKg?: number | null;
  cbm?: number | null;
  poNo?: string | null;
  styleNo?: string | null;
  hsCode?: string | null;
  pcs: number;
  ctns: number;
  fobPrice?: number | null;
  totalFob: number;
  description?: string | null;
  etdPort?: string | null;
  remark?: string | null;
  owner?: Person | null;
  covering: boolean;
  coveringFor?: string | null;
  stageChangedAt: string;
}

export interface PlansSummary {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  exception: number;
  notInvoiced: number;
}

export interface PlansPage {
  items: PlanRow[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  summary: PlansSummary;
}

export interface ShipmentQuery {
  search?: string;
  direction?: ShipmentDirection;
  status?: ShipmentStatus;
  clientId?: number;
  month?: string;
  notInvoiced?: boolean;
  scope?: "all" | "mine";
  pageNumber?: number;
  pageSize?: number;
}

export interface DocumentVersion {
  id: number;
  version: number;
  url: string;
  sizeBytes: number;
  uploadedBy?: Person | null;
  uploadedAt: string;
}

export interface ShipmentDocument {
  id: number;
  type: DocumentType;
  typeLabel: string;
  fileName: string;
  url: string;
  contentType?: string | null;
  sizeBytes: number;
  version: number;
  uploadedBy?: Person | null;
  uploadedAt: string;
  duplicateOfId?: number | null;
  olderVersions: DocumentVersion[];
}

export interface ShipmentEvent {
  id: number;
  type: ShipmentEventType;
  fromStage?: string | null;
  toStage?: string | null;
  note?: string | null;
  user?: Person | null;
  at: string;
}

export interface ShipmentDeclarationRow {
  id: number;
  declarationNo: string;
  declarationDate: string;
  notes?: string | null;
  hasDocuments: boolean;
  invoiced: boolean;
  toIssue: number;
}

/** Fields the form edits (all tabs). */
export interface ShipmentFields {
  direction: ShipmentDirection;
  freight: FreightMethod;
  loadType: LoadType;
  clientId: number;
  clearedBy: ClearedBy;
  incoterm?: string | null;
  receivedDocumentDate?: string | null;
  isException: boolean;
  shipperName?: string | null;
  consigneeName?: string | null;
  forwarderName?: string | null;
  brokerName?: string | null;
  originCountry?: string | null;
  destinationCountry?: string | null;
  material?: string | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  cbm?: number | null;
  clearancePortId?: number | null;
  etdPort?: string | null;
  bookingNo?: string | null;
  hblNo?: string | null;
  hblDate?: string | null;
  vessel?: string | null;
  voyageNo?: string | null;
  flightNo?: string | null;
  crd?: string | null;
  etd?: string | null;
  atd?: string | null;
  eta?: string | null;
  ata?: string | null;
  arriveFty?: string | null;
  checkInDate?: string | null;
  doDate?: string | null;
  permitStatus?: PermitStatus | null;
  authorizeDate?: string | null;
  cutOffDate?: string | null;
  airCutoffAt?: string | null;
  cyCutoffAt?: string | null;
  siCutoffAt?: string | null;
  vgmCutoffAt?: string | null;
  stuffingDate?: string | null;
  thcHblNo?: string | null;
  thcHblDate?: string | null;
  thcHblAmount?: number | null;
  coForm?: string | null;
  coNumber?: string | null;
  coStatus?: string | null;
  notes?: string | null;
}

export interface ShipmentDetail extends ShipmentFields {
  id: number;
  jobNo: string;
  clientName: string;
  clientCode?: string | null;
  clientHasCdc: boolean;
  clientEmail?: string | null;
  clientContact?: string | null;
  status: ShipmentStatus;
  clearanceStatus: ClearanceStatus;
  stage: string;
  stageLabel: string;
  stageChangedAt: string;
  stages: StageInfo[];
  owner?: Person | null;
  backup?: Person | null;
  operators: Person[];
  grossWeightKg?: number | null;
  invoiceValue?: number | null;
  currency?: string | null;
  clearancePortCode?: string | null;
  clearancePortName?: string | null;
  invoices: CargoInvoice[];
  containers: ShipmentContainerRow[];
  declarations: ShipmentDeclarationRow[];
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canCancel: boolean;
  documents: ShipmentDocument[];
  history: ShipmentEvent[];
}

export interface SaveShipmentDto extends ShipmentFields {
  ownerId?: number | null;
  invoices: SaveCargoInvoice[];
  containers: { containerNo: string; size?: string | null; linerSeal?: string | null; customsSeal?: string | null; truckNo?: string | null }[];
  declarations: { id?: number | null; declarationNo?: string | null; declarationDate?: string | null; notes?: string | null }[];
}

export interface ShipmentSuggestions {
  consignees: string[];
  forwarders: string[];
  shippers: string[];
  brokers: string[];
  materials: string[];
  etdPorts: string[];
}

export interface RequestDocumentsDto {
  documents: string[];
  neededBy?: string | null;
  message?: string | null;
  sendEmail: boolean;
}

/* ---------------------------------- My Work ---------------------------------- */

export interface Covering {
  userId: number;
  userName: string;
  imageUrl?: string | null;
  until: string;
  jobs: number;
}

export interface WorkAlert {
  kind: "paper" | "late";
  title: string;
  detail: string;
  link?: string | null;
  tone: "danger" | "warning" | "info";
}

export interface MyClient {
  id: number;
  companyName: string;
  code?: string | null;
  isPrimary: boolean;
  coveringFor?: string | null;
  openJobs: number;
}

export interface MyWork {
  waiting: PlanRow[];
  toInvoice: PlanRow[];
  arrivingSoon: number;
  expiringPapers: number;
  covering: Covering[];
  alerts: WorkAlert[];
  clients: MyClient[];
}

/* ------------------------------- Client papers ------------------------------- */

export type ClientPaperType =
  | "AuthorizationLetter"
  | "CdcMasterList"
  | "PatentTax"
  | "VatCertificate"
  | "BusinessRegistration"
  | "BrokerCard"
  | "Other";

export interface ClientPaper {
  id: number;
  type: ClientPaperType;
  typeLabel: string;
  title?: string | null;
  number?: string | null;
  validUntil?: string | null;
  fileName?: string | null;
  url?: string | null;
  notes?: string | null;
  createdAt: string;
}

/* ------------------------------- Notifications ------------------------------- */

export interface AppNotification {
  id: number;
  title: string;
  body?: string | null;
  link?: string | null;
  kind: "Workflow" | "Covering" | "Client" | string;
  isRead: boolean;
  createdAt: string;
}
