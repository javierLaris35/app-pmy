import { InboxCarrier } from "./inbox";

export type RequestType = "entregar" | "regresar" | "localizar" | "aclarar" | "referencias" | "otro";
export type RequestSituation = "atender" | "revisar" | "no_se_hace";
export type RequestView = "abiertas" | "resueltas" | "todas";

export interface RequestListItem {
  id: string;
  inboxMessageId: string;
  carrier: InboxCarrier;
  subject: string;
  fromAddress: string;
  fromName: string | null;
  type: RequestType;
  subsidiaryId: string | null;
  subsidiaryName: string | null;
  receivedAt: string;
  lastMessageAt: string;
  deadlineAt: string | null;
  status: "abierta" | "resuelta";
  managerNotifiedAt: string | null;
  managerError: string | null;
  trackings: string[];
  guides: { total: number; atender: number; revisar: number; noSeHace: number; enRuta: number };
  driversNotified: number;
  driverErrors: number;
}

export interface RequestListResult {
  counts: { abiertas: number; resueltas: number };
  items: RequestListItem[];
}

export interface RequestGuideRecord {
  id: string;
  kind: "shipment" | "charge";
  status: string;
  createdAt: string;
  subsidiaryName: string | null;
  routeName: string | null;
  routeDay: string | null;
  routeOpen: boolean;
  drivers: string[];
  /** Es el registro que se está usando. */
  current: boolean;
  /** Del viaje actual: se puede elegir. */
  selectable: boolean;
}

export interface RequestGuide {
  id: string;
  trackingNumber: string;
  recordId: string | null;
  recordsCount: number;
  situation: RequestSituation;
  reason: string | null;
  maxPriority: boolean;
  systemStatus: string | null;
  fedexStatus: string | null;
  fedexEventAt: string | null;
  fedexCheckedAt: string | null;
  fedexFailingSince: string | null;
  driverNotifiedAt: string | null;
  driverNotifiedName: string | null;
  driverError: string | null;
  recipientName: string | null;
  recipientAddress: string | null;
  recipientZip: string | null;
  recipientPhone: string | null;
  commitDateTime: string | null;
  dispatch: { id: string; day: string | null; stale: boolean; routeName: string | null; vehicle: string | null; drivers: { name: string; phone: string | null }[] } | null;
  /** El sistema y FedEx no coinciden en si ya terminó. */
  differs: boolean;
  records: RequestGuideRecord[];
}

export interface RequestSend {
  id: string;
  createdAt: string;
  channel: "whatsapp" | "campana" | "correo";
  recipientName: string | null;
  title: string | null;
  body: string;
  status: "enviado" | "fallido" | "en_cola";
  error: string | null;
}

export interface RequestDetail {
  request: {
    id: string;
    carrier: InboxCarrier;
    subject: string;
    fromAddress: string;
    fromName: string | null;
    type: RequestType;
    subsidiaryId: string | null;
    subsidiaryName: string | null;
    subsidiarySource: "guias" | "correo" | "manual" | null;
    receivedAt: string;
    deadlineAt: string | null;
    status: "abierta" | "resuelta";
    resolvedAt: string | null;
    resolvedByName: string | null;
    resolvedNote: string | null;
    validatedAt: string | null;
    managerNotifiedAt: string | null;
    managerError: string | null;
  };
  messages: { id: string; subject: string; fromAddress: string; fromName: string | null; receivedAt: string; textTop: string | null }[];
  sends: RequestSend[];
  guides: RequestGuide[];
}

export interface RequestRule {
  type: Exclude<RequestType, "otro">;
  phrases: string[];
}

export interface RequestSettings {
  driversEnabled: boolean;
  managersEnabled: boolean;
  driversEnabledAt: string | null;
  managersEnabledAt: string | null;
  rules: RequestRule[];
  forwarders: string[];
}
