/** Super Admin portal endpoints. Types are generated, as in api/client.ts. */

import { download, json, qs, request } from "@/api/client";
import type { components } from "@/api/schema";

type S = components["schemas"];

export type PortalMe = S["PortalMeOut"];
export type Service = S["ServiceOut"];
export type HourPoint = S["HourPoint"];
export type Uptime = S["UptimeOut"];
export type AuditRow = S["AuditRowOut"];
export type Staff = S["StaffOut"];
export type Role = S["RoleOut"];
export type Change = S["ChangeOut"];
export type Hub = S["HubOut"];
export type Device = S["DeviceOut"];
export type WorkOrder = S["WorkOrderOut"];
export type Incident = S["IncidentOut"];
export type Note = S["NoteOut"];
export type Setting = S["SettingOut"];
export type Screen = S["ScreenOut"];
export type ScreenContent = S["ScreenContent"];
export type Release = S["ReleaseOut"];
export type Webhook = S["WebhookOut"];
export type ApiKey = S["ApiKeyOut"];

const P = "/platform";
const get = <T>(path: string) => request<T>(P + path);
const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(P + path, { method, ...(body === undefined ? {} : json(body)) });

export interface AuditFilters {
  q?: string;
  group?: string;
  severity?: string;
  since?: string;
  until?: string;
}

export const portal = {
  me: () => get<PortalMe>("/me"),
  mfaSetup: () => send<S["MfaSetupOut"]>("POST", "/mfa/setup"),
  mfaConfirm: (code: string) => send<S["MfaConfirmedOut"]>("POST", "/mfa/confirm", { code }),
  people: () => get<S["PersonOut"][]>("/people"),
  search: (q: string) => get<S["SearchHit"][]>(`/search${qs({ q })}`),

  dashboard: () => get<S["PortalDashboardOut"]>("/dashboard"),
  monitoring: () => get<S["MonitoringOut"]>("/monitoring"),

  team: () => get<Staff[]>("/team"),
  addStaff: (b: S["StaffCreateIn"]) => send<S["StaffCreatedOut"]>("POST", "/team", b),
  updateStaff: (id: string, b: S["StaffUpdateIn"]) =>
    send<S["StaffUpdatedOut"]>("PATCH", `/team/${id}`, b),
  resetPassword: (id: string) => send<S["PasswordResetOut"]>("POST", `/team/${id}/reset-password`),
  resetMfa: (id: string) => send<S["StaffUpdatedOut"]>("POST", `/team/${id}/reset-mfa`),

  permissions: () => get<S["PermissionsOut"]>("/permissions"),
  createRole: (b: S["RoleCreateIn"]) => send<Change>("POST", "/roles", b),
  updateRole: (slug: string, b: S["RoleUpdateIn"]) => send<Change>("PUT", `/roles/${slug}`, b),
  changes: (decided: boolean) => get<Change[]>(`/changes${qs({ decided })}`),
  decide: (id: string, action: "approve" | "reject" | "cancel", note?: string) =>
    send<Change>("POST", `/changes/${id}/decision`, { action, note: note || null }),

  hubs: () => get<Hub[]>("/hubs"),
  addHub: (b: Partial<S["StationCreateIn"]> & { name: string }) => send<Hub>("POST", "/hubs", b),
  updateHub: (id: string, b: S["StationUpdateIn"]) => send<Hub>("PUT", `/hubs/${id}`, b),
  setHubActive: (id: string, is_active: boolean, reason: string) =>
    send<Hub>("PATCH", `/hubs/${id}/active`, { is_active, reason: reason || null }),
  hubOutlets: (id: string) => get<S["PersonOut"][]>(`/hubs/${id}/outlets`),

  devices: () => get<Device[]>("/devices"),
  device: (id: string) => get<S["DeviceDetailOut"]>(`/devices/${id}`),
  selfTest: (id: string) => send<S["DeviceCommandOut"]>("POST", `/devices/${id}/self-test`),
  diagnostics: () => send<S["DiagnosticsOut"]>("POST", "/devices/diagnostics"),

  workOrders: () => get<S["WorkOrdersOut"]>("/work-orders"),
  workOrder: (id: string) => get<S["WorkOrderDetailOut"]>(`/work-orders/${id}`),
  addWorkOrder: (b: S["WorkOrderIn"]) => send<S["WorkOrderDetailOut"]>("POST", "/work-orders", b),
  updateWorkOrder: (id: string, b: S["WorkOrderUpdateIn"]) =>
    send<S["WorkOrderDetailOut"]>("PATCH", `/work-orders/${id}`, b),

  incidents: () => get<S["IncidentsOut"]>("/incidents"),
  incident: (id: string) => get<S["IncidentDetailOut"]>(`/incidents/${id}`),
  addIncident: (b: S["IncidentIn"]) => send<S["IncidentDetailOut"]>("POST", "/incidents", b),
  updateIncident: (id: string, b: S["IncidentUpdateIn"]) =>
    send<S["IncidentDetailOut"]>("PATCH", `/incidents/${id}`, b),

  config: () => get<Setting[]>("/config"),
  changeConfig: (values: Record<string, boolean | number>, reason: string) =>
    send<S["ConfigChangeOut"]>("POST", "/config/changes", { values, reason: reason || null }),

  screens: () => get<Screen[]>("/screens"),
  screenVersions: (key: string) => get<S["ScreenVersionOut"][]>(`/screens/${key}/versions`),
  saveDraft: (key: string, b: ScreenContent) =>
    send<S["ScreenVersionOut"]>("PUT", `/screens/${key}/draft`, b),
  publishScreen: (key: string) => send<S["ScreenVersionOut"]>("POST", `/screens/${key}/publish`),

  releases: () => get<Release[]>("/releases"),
  addRelease: (b: S["ReleaseIn"]) => send<Release>("POST", "/releases", b),
  releaseAction: (id: string, action: S["ReleaseActionIn"]["action"], reason?: string) =>
    send<Release>("POST", `/releases/${id}/actions`, { action, reason: reason || null }),

  audit: (f: AuditFilters, offset: number, limit: number) =>
    get<S["AuditPageOut"]>(`/audit${qs({ ...f, offset, limit })}`),
  exportAudit: (f: AuditFilters) => download(`${P}/audit.csv${qs({ ...f })}`, "chargehub-audit.csv"),

  integrations: () => get<S["IntegrationsOut"]>("/integrations"),
  addKey: (b: S["ApiKeyIn"]) => send<S["ApiKeyCreatedOut"]>("POST", "/api-keys", b),
  revokeKey: (id: string) => send<void>("DELETE", `/api-keys/${id}`),
  addWebhook: (b: S["WebhookIn"]) => send<S["WebhookCreatedOut"]>("POST", "/webhooks", b),
  setWebhook: (id: string, is_active: boolean) =>
    send<void>("PATCH", `/webhooks/${id}`, { is_active }),
  removeWebhook: (id: string) => send<void>("DELETE", `/webhooks/${id}`),
  testWebhook: (id: string) => send<S["WebhookTestOut"]>("POST", `/webhooks/${id}/test`),
};
