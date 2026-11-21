import { api } from "../lib/api";
import type {
  AppNotification,
  ClientPaper,
  ClientPaperType,
  DocumentType,
  MyWork,
  PlansPage,
  RequestDocumentsDto,
  SaveShipmentDto,
  ShipmentDetail,
  ShipmentQuery,
  ShipmentSuggestions,
} from "../types/shipment";

const BASE = "/shipments";

export const fetchShipments = async (query: ShipmentQuery): Promise<PlansPage> =>
  (await api.get<PlansPage>(BASE, { params: query })).data;

export const fetchSuggestions = async (): Promise<ShipmentSuggestions> => (await api.get(`${BASE}/suggestions`)).data;

export const fetchShipment = async (id: number): Promise<ShipmentDetail> =>
  (await api.get<ShipmentDetail>(`${BASE}/${id}`)).data;

export const fetchMyWork = async (): Promise<MyWork> => (await api.get<MyWork>(`${BASE}/my-work`)).data;

export const fetchMyWorkCount = async (): Promise<number> => (await api.get<number>(`${BASE}/my-work/count`)).data;

export const createShipment = async (data: SaveShipmentDto): Promise<ShipmentDetail> =>
  (await api.post<ShipmentDetail>(BASE, data)).data;

export const updateShipment = async (id: number, data: SaveShipmentDto): Promise<ShipmentDetail> =>
  (await api.put<ShipmentDetail>(`${BASE}/${id}`, data)).data;

export const cancelShipment = async (id: number, reason: string): Promise<ShipmentDetail> =>
  (await api.post<ShipmentDetail>(`${BASE}/${id}/cancel`, { reason })).data;

/** Uploads files with a document type each (same order). */
export const uploadShipmentDocuments = async (
  id: number,
  files: { file: File; type: DocumentType }[],
): Promise<ShipmentDetail> => {
  const form = new FormData();
  for (const f of files) {
    form.append("files", f.file);
    form.append("types", f.type);
  }
  return (await api.post<ShipmentDetail>(`${BASE}/${id}/documents`, form)).data;
};

export const removeShipmentDocument = async (id: number, documentId: number): Promise<ShipmentDetail> =>
  (await api.delete<ShipmentDetail>(`${BASE}/${id}/documents/${documentId}`)).data;

export const requestDocuments = async (
  id: number,
  data: RequestDocumentsDto,
): Promise<{ emailed: boolean; emailedTo?: string | null }> =>
  (await api.post(`${BASE}/${id}/request-documents`, data)).data;

/* ------------------------------- Client papers ------------------------------- */

export interface SavePaperForm {
  type: ClientPaperType;
  title?: string;
  number?: string;
  validUntil?: string;
  notes?: string;
  file?: File | null;
}

const paperForm = (data: SavePaperForm) => {
  const form = new FormData();
  form.append("type", data.type);
  if (data.title) form.append("title", data.title);
  if (data.number) form.append("number", data.number);
  if (data.validUntil) form.append("validUntil", data.validUntil);
  if (data.notes) form.append("notes", data.notes);
  if (data.file) form.append("file", data.file);
  return form;
};

export const fetchClientPapers = async (clientId: number): Promise<ClientPaper[]> =>
  (await api.get<ClientPaper[]>(`/clients/${clientId}/papers`)).data;

export const saveClientPaper = async (clientId: number, paperId: number | null, data: SavePaperForm): Promise<ClientPaper> =>
  paperId
    ? (await api.put<ClientPaper>(`/clients/${clientId}/papers/${paperId}`, paperForm(data))).data
    : (await api.post<ClientPaper>(`/clients/${clientId}/papers`, paperForm(data))).data;

export const deleteClientPaper = async (clientId: number, paperId: number): Promise<void> => {
  await api.delete(`/clients/${clientId}/papers/${paperId}`);
};

/* ------------------------------- Notifications ------------------------------- */

export const fetchNotifications = async (): Promise<{ items: AppNotification[]; unreadCount: number }> =>
  (await api.get("/notifications")).data;

export const markNotificationRead = async (id: number): Promise<void> => {
  await api.post(`/notifications/${id}/read`);
};

export const markAllNotificationsRead = async (): Promise<void> => {
  await api.post("/notifications/read-all");
};
