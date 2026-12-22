import { axiosConfig } from "../axios-config";
import { InboxCarrier } from "../types/inbox";
import { RequestDetail, RequestListResult, RequestSettings, RequestType, RequestView } from "../types/inbox-requests";

const base = "/inbox-requests";

export interface RequestListParams {
  view: RequestView;
  carrier: InboxCarrier;
  subsidiaryId?: string;
  from?: string;
  to?: string;
}

export const getRequests = async (p: RequestListParams) => (await axiosConfig.get<RequestListResult>(base, { params: p })).data;
export const getRequest = async (id: string) => (await axiosConfig.get<RequestDetail>(`${base}/${id}`)).data;
export const validateRequest = async (id: string) => (await axiosConfig.post<RequestDetail>(`${base}/${id}/validate`)).data;
export const notifyRequest = async (id: string) => (await axiosConfig.post<{ drivers: number; managers: number; errors: string[] }>(`${base}/${id}/notify`)).data;
export const resolveRequest = async (id: string, note: string) => (await axiosConfig.post(`${base}/${id}/resolve`, { note })).data;
export const markRequestAnswered = async (id: string, note: string) => (await axiosConfig.post(`${base}/${id}/answered`, { note })).data;
export const reopenRequest = async (id: string) => (await axiosConfig.post(`${base}/${id}/reopen`)).data;
export const setRequestSubsidiary = async (id: string, subsidiaryId: string) => (await axiosConfig.post(`${base}/${id}/subsidiary`, { subsidiaryId })).data;
export const setRequestType = async (id: string, type: RequestType) => (await axiosConfig.post(`${base}/${id}/type`, { type })).data;
export const chooseRequestRecord = async (id: string, guideId: string, recordId: string) =>
  (await axiosConfig.post(`${base}/${id}/guides/${guideId}/record`, { recordId })).data;
export const getRequestSettings = async () => (await axiosConfig.get<RequestSettings>(`${base}/settings`)).data;
export const updateRequestSettings = async (body: Partial<Pick<RequestSettings, "driversEnabled" | "managersEnabled" | "rules" | "forwarders" | "autoCloseDays">>) =>
  (await axiosConfig.put<RequestSettings>(`${base}/settings`, body)).data;

export async function downloadRequestExcel(id: string, subject: string): Promise<void> {
  const res = await axiosConfig.get(`${base}/${id}/excel`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${subject.replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 60) || "solicitud"}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
