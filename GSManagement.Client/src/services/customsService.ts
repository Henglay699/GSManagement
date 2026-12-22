import { api } from "../lib/api";
import type { PagedResult } from "../types/common";
import type {
  BillingDocType,
  BillingDocument,
  BillingMonth,
  BrokerMonth,
  CdcImportResult,
  CdcItem,
  CdcItemDetail,
  CdcList,
  CdcMasterList,
  CdcOption,
  ClientBilling,
  CompanyProfile,
  CustomsLookups,
  CustomsPort,
  CustomsSettings,
  DocumentListItem,
  DocumentQuery,
  ExchangeRate,
  IssueResult,
  Ledger,
  MonthPack,
  PaymentMethod,
  Receipt,
  SaveCdcItem,
  SaveCdcMasterList,
  SaveCharge,
  SaveDeclaration,
  ShipmentCustoms,
  StatementKind,
} from "../types/customs";

/** Saves a file the API sends back (Excel exports). */
async function download(url: string, params: Record<string, unknown>, fallbackName: string) {
  const res = await api.get(url, { params, responseType: "blob" });
  const disposition = String(res.headers["content-disposition"] ?? "");
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const href = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/* ------------------------------- Settings ------------------------------- */

export const fetchCustomsSettings = async (): Promise<CustomsSettings> => (await api.get("/settings/customs")).data;
export const fetchCompany = async (): Promise<CompanyProfile> => (await api.get("/accounting/company")).data;
export const fetchCustomsLookups = async (): Promise<CustomsLookups> => (await api.get("/settings/customs/lookups")).data;
export const saveCompany = async (data: CompanyProfile): Promise<CompanyProfile> => (await api.put("/settings/company", data)).data;
export const saveExchangeRate = async (data: { effectiveDate: string; khrPerUsd: number }): Promise<ExchangeRate> =>
  (await api.post("/settings/exchange-rates", data)).data;
export const deleteExchangeRate = async (id: number): Promise<void> => {
  await api.delete(`/settings/exchange-rates/${id}`);
};
export const savePort = async (
  id: number | null,
  data: { code: string; number?: string | null; name: string; isActive: boolean },
): Promise<CustomsPort> =>
  id ? (await api.put(`/settings/ports/${id}`, data)).data : (await api.post("/settings/ports", data)).data;

/* ------------------------------- Shipment customs ------------------------------- */

export const fetchShipmentCustoms = async (id: number): Promise<ShipmentCustoms> => (await api.get(`/shipments/${id}/customs`)).data;
export const updateDeclaration = async (id: number, data: SaveDeclaration): Promise<ShipmentCustoms> =>
  (await api.put(`/declarations/${id}`, data)).data;
export const saveCharges = async (id: number, charges: SaveCharge[]): Promise<ShipmentCustoms> =>
  (await api.put(`/declarations/${id}/charges`, { charges })).data;
export const issueDeclaration = async (id: number, types?: BillingDocType[]): Promise<IssueResult> =>
  (await api.post(`/declarations/${id}/issue`, { types: types ?? null })).data;

/* ------------------------------- CDC ------------------------------- */

export const fetchCdc = async (clientId: number, listId?: number | null): Promise<CdcList> =>
  (await api.get("/cdc", { params: { clientId, listId: listId ?? undefined } })).data;
export const saveCdcList = async (clientId: number, id: number | null, data: SaveCdcMasterList): Promise<CdcMasterList> =>
  id
    ? (await api.put(`/cdc/lists/${id}`, data, { params: { clientId } })).data
    : (await api.post("/cdc/lists", data, { params: { clientId } })).data;
export const deleteCdcList = async (id: number): Promise<void> => {
  await api.delete(`/cdc/lists/${id}`);
};
export const fetchCdcOptions = async (clientId: number): Promise<CdcOption[]> =>
  (await api.get("/cdc/options", { params: { clientId } })).data;
export const fetchCdcItem = async (id: number): Promise<CdcItemDetail> => (await api.get(`/cdc/${id}`)).data;
export const saveCdcItem = async (listId: number, id: number | null, data: SaveCdcItem): Promise<CdcItem> =>
  id ? (await api.put(`/cdc/${id}`, data, { params: { listId } })).data : (await api.post("/cdc", data, { params: { listId } })).data;
export const deleteCdcItem = async (id: number): Promise<void> => {
  await api.delete(`/cdc/${id}`);
};
export const importCdc = async (listId: number, file: File, dryRun: boolean, updateOpening: boolean): Promise<CdcImportResult> => {
  const form = new FormData();
  form.append("file", file);
  return (await api.post("/cdc/import", form, { params: { listId, dryRun, updateOpening } })).data;
};
export const exportCdc = (listId: number) => download("/cdc/export", { listId }, "CDC master list.xlsx");

/* ------------------------------- Accounting ------------------------------- */

export const fetchLedger = async (month: string, clientId?: number, search?: string): Promise<Ledger> =>
  (await api.get("/accounting/ledger", { params: { month, clientId, search } })).data;
export const exportLedger = (month: string, clientId?: number) =>
  download("/accounting/ledger/export", { month, clientId }, `Monthly ledger ${month}.xlsx`);

export const fetchBroker = async (month: string): Promise<BrokerMonth> => (await api.get("/accounting/broker", { params: { month } })).data;
export const payBroker = async (declarationIds: number[], paidOn: string | null): Promise<number> =>
  (await api.post("/accounting/broker/pay", { declarationIds, paidOn })).data;

export const fetchBillingMonth = async (month: string): Promise<BillingMonth> =>
  (await api.get("/accounting/billing", { params: { month } })).data;
export const fetchClientBilling = async (clientId: number, month: string): Promise<ClientBilling> =>
  (await api.get(`/accounting/billing/${clientId}`, { params: { month } })).data;
export const fetchMonthPack = async (clientId: number, month: string): Promise<MonthPack> =>
  (await api.get(`/accounting/billing/${clientId}/pack`, { params: { month } })).data;
export const issueMonth = async (clientId: number, month: string): Promise<IssueResult> =>
  (await api.post(`/accounting/billing/${clientId}/issue`, { month })).data;

export const fetchDocuments = async (query: DocumentQuery): Promise<PagedResult<DocumentListItem>> =>
  (await api.get("/accounting/documents", { params: query })).data;
export const fetchDocument = async (id: number): Promise<BillingDocument> => (await api.get(`/accounting/documents/${id}`)).data;
export const voidDocument = async (id: number, reason: string): Promise<BillingDocument> =>
  (await api.post(`/accounting/documents/${id}/void`, { reason })).data;
export const issueOtherDebitNote = async (data: {
  clientId: number;
  docDate: string;
  reference?: string | null;
  notes?: string | null;
  lines: SaveCharge[];
}): Promise<BillingDocument> => (await api.post("/accounting/documents/debit-note", data)).data;

export const fetchReceipts = async (month?: string, clientId?: number): Promise<Receipt[]> =>
  (await api.get("/accounting/receipts", { params: { month, clientId } })).data;
export const fetchReceipt = async (id: number): Promise<Receipt> => (await api.get(`/accounting/receipts/${id}`)).data;
export const recordReceipt = async (data: {
  clientId: number;
  month: string;
  kind: StatementKind;
  receiptDate: string;
  amount: number;
  method: PaymentMethod;
  paymentRef?: string | null;
  note?: string | null;
}): Promise<Receipt> => (await api.post("/accounting/receipts", data)).data;
export const voidReceipt = async (id: number, reason: string): Promise<Receipt> =>
  (await api.post(`/accounting/receipts/${id}/void`, { reason })).data;
